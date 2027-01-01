// Sign-in, invites, single sign-on and SCIM: addresses, limits, confirmed emails and who may join a firm.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { randomBytes, randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const ROOT = path.join(import.meta.dirname, "..");
const OK = 200;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const TOO_MANY = 429;
const CONFLICT = 409;
const SEE_OTHER = 303;
const KEY_BYTES = 32;
const TAG_LEN = 8;
const STEP_MS = 30_000;
const BCRYPT_MAX = 72;
const MAX_TRIES = 5;
const HOUR_S = 3600;
const SECOND_MS = 1000;

process.env.CONNECTOR_KEY = randomBytes(KEY_BYTES).toString("hex");
process.env.APP_URL = "http://localhost:3100";

const require = createRequire(import.meta.url);
type Idp = { metadata: string; response: (o: { email: string; audience: string; acs: string }) => string };
const { makeIdp } = require("./helpers/fake-idp.cjs") as { makeIdp: () => Idp };

/** Stand-ins for the two parts of Next that need its server, so the real route handlers run here. */
const jar = new Map<string, string>();
let sent = new Headers();
const stub = (name: string, exports: unknown) => {
  const at = require.resolve(name);
  require.cache[at] = { id: at, filename: at, loaded: true, exports } as unknown as NodeJS.Module;
};
stub("next/navigation", { redirect: (to: string) => { throw new Error(`redirect ${to}`); } });
stub("next/headers", {
  headers: async () => sent,
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (c: string | { name: string }) => void jar.delete(typeof c === "string" ? c : c.name),
  }),
});
/** Call a route the way the browser does. */
function call(handler: (req: Request) => Promise<Response>, body: unknown): Promise<Response> {
  return handler(new Request("http://app.test/api", { method: "POST", headers: { origin: "http://app.test", host: "app.test" }, body: JSON.stringify(body) }));
}

const tag = randomUUID().slice(0, TAG_LEN);
const firm = randomUUID();
const other = randomUUID();
const owner = randomUUID();
const domain = `id-${tag}.com`;
const tenant = randomUUID();
const base = "http://x/scim";

const load = async () => ({
  db: await import("../lib/db"),
  accounts: await import("../lib/accounts"),
  sso: await import("../lib/sso"),
  scim: await import("../lib/scim"),
  totp: await import("../lib/totp"),
  passwords: await import("../lib/passwords"),
});
let lib: Awaited<ReturnType<typeof load>>;
let microsoft: Server;
/** What the pretend Microsoft answers with. */
let account: { claims: Record<string, unknown>; mail: string; id: string };

const statusOf = (status: number) => (e: { status?: number }) => e.status === status;
const roleIn = async (orgId: string, userId: string) => (await lib.db.query<{ role: string }>("SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2", [orgId, userId]))[0]?.role;

/** A person with a password, two-step, a browser session and a Word token, in another firm. */
async function person(email: string, confirmed: boolean): Promise<string> {
  const { query } = lib.db;
  const id = randomUUID();
  await query("INSERT INTO users (id, email, name, password_hash, totp_secret, totp_enabled_at) VALUES ($1, $2, 'Pat Early', $3, 'sealed', now())", [id, email, await lib.passwords.hashPassword("first-password")]);
  await query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [other, id]);
  await query("INSERT INTO sessions (token_hash, user_id, active_org, expires_at) VALUES ($1, $2, $3, now() + interval '1 day')", [randomUUID(), id, other]);
  await query("INSERT INTO addin_tokens (token_hash, user_id, org_id, expires_at) VALUES ($1, $2, $3, now() + interval '1 day')", [randomUUID(), id, other]);
  if (confirmed) await query("UPDATE users SET email_confirmed_at = now() WHERE id = $1", [id]);
  return id;
}

/** Which of the person's old ways in still work. */
async function waysIn(id: string) {
  const { query } = lib.db;
  const u = (await query<{ password_hash: string; totp_enabled_at: Date | null }>("SELECT password_hash, totp_enabled_at FROM users WHERE id = $1", [id]))[0];
  return {
    password: await lib.passwords.verifyPassword("first-password", u.password_hash),
    twoStep: u.totp_enabled_at !== null,
    sessions: (await query("SELECT 1 FROM sessions WHERE user_id = $1", [id])).length,
    word: (await query("SELECT 1 FROM addin_tokens WHERE user_id = $1", [id])).length,
  };
}
const CLEARED = { password: false, twoStep: false, sessions: 0, word: 0 };
const KEPT = { password: true, twoStep: true, sessions: 1, word: 1 };

const token = (claims: Record<string, unknown>) => `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x`;
const claimsFrom = (tid: string) => ({ aud: "app-id", iss: `https://login.microsoftonline.com/${tid}/v2.0`, tid, exp: Date.now() / SECOND_MS + HOUR_S });
const withMicrosoft = async () => lib.sso.resolveIdentity(await lib.sso.finishOidc("microsoft", "code", "verifier"));

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  microsoft = createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(req.url?.includes("/token") ? { access_token: "a", id_token: token(account.claims) } : { id: account.id, mail: account.mail, displayName: "Mia" }));
  });
  await new Promise<void>((done) => microsoft.listen(0, "127.0.0.1", done));
  const at = `http://127.0.0.1:${(microsoft.address() as AddressInfo).port}`;
  Object.assign(process.env, { MS_LOGIN_URL: at, MS_GRAPH_URL: at, MS_CLIENT_ID: "app-id", MS_CLIENT_SECRET: "secret" });
  lib = await load();
  const { query } = lib.db;
  await query("INSERT INTO organizations (id, name) VALUES ($1, 'Identity firm'), ($2, 'Early firm')", [firm, other]);
  await query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Olga', 'x')", [owner, `olga@${domain}`]);
  await query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner')", [firm, owner]);
  await query("INSERT INTO org_domains (org_id, domain, token, verified_at) VALUES ($1, $2, 'x', now())", [firm, domain]);
});

after(async () => {
  if (!url) return;
  microsoft.close();
  const { query, getPool } = lib.db;
  await query("DELETE FROM organizations WHERE id = ANY($1)", [[firm, other]]);
  await query("DELETE FROM users WHERE email LIKE $1", [`%${tag}%`]);
  await getPool().end();
});

// Addresses

test("redirects use the app's public address, never the server's own", async () => {
  const { appUrl, goTo } = await import("../lib/app-url");
  const behindProxy = (headers: Record<string, string> = {}) => new Request("https://0.0.0.0:3000/api/sso/google/callback", { headers });
  const res = goTo(behindProxy(), "/vault?a=1#b");
  assert.equal(res.status, SEE_OTHER);
  assert.equal(res.headers.get("location"), "http://localhost:3100/vault?a=1#b");
  const saved = process.env.APP_URL;
  delete process.env.APP_URL;
  try {
    assert.equal(appUrl(behindProxy({ "x-forwarded-host": "dev.test", "x-forwarded-proto": "https" })), "https://dev.test");
    assert.equal(appUrl(new Request("http://0.0.0.0:3000/x", { headers: { host: "localhost:3000" } })), "http://localhost:3000");
  } finally {
    process.env.APP_URL = saved;
  }
});

test("no route builds a redirect from req.url", () => {
  const routes = readdirSync(path.join(ROOT, "app"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("route.ts"));
  const hits = routes.filter((f) => {
    const text = readFileSync(path.join(ROOT, "app", f), "utf8");
    return text.includes("redirect(new URL(");
  });
  assert.deepEqual(hits, []);
});

test("a next link stays on this site, read the way a browser reads it", async () => {
  const { safeNext } = await import("../lib/safe-next");
  for (const away of ["https://example.com", "//example.com", "/\\example.com", "/\t/example.com", "/\n/example.com", "\t//example.com", "chat", "", null]) assert.equal(safeNext(away), "/chat", JSON.stringify(away));
  for (const here of ["/vault", "/join/abc?x=1#y", "/login?next=%2Fvault"]) assert.equal(safeNext(here), here);
});

test("Office may frame the Word and Outlook panes, and nothing else may be framed", async () => {
  const config = (await import("../next.config")).default;
  const { pathToRegexp } = require("next/dist/compiled/path-to-regexp") as { pathToRegexp: (source: string) => RegExp };
  const rules = await config.headers!();
  const headersFor = (at: string) => rules.filter((r) => pathToRegexp(r.source).test(at)).flatMap((r) => r.headers);
  for (const pane of ["/word", "/word/signin", "/outlook", "/outlook/manifest.xml"]) {
    const h = headersFor(pane);
    assert.ok(!h.some((x) => x.key === "X-Frame-Options"), pane);
    assert.ok(h.some((x) => x.key === "Content-Security-Policy" && x.value.includes("https://*.office.com")), pane);
  }
  for (const page of ["/chat", "/wordsmith", "/outlooks", "/"]) assert.ok(headersFor(page).some((x) => x.key === "X-Frame-Options" && x.value === "DENY"), page);
});

test("a 401 on a signed-out page is shown there; elsewhere the person signs in and comes back", async () => {
  const { signInAgain } = await import("../lib/sign-in-path");
  for (const page of ["/login", "/join/abc", "/reset/abc", "/sso", "/signup", "/forgot"]) assert.equal(signInAgain(page, "?next=%2Fvault"), null, page);
  assert.equal(signInAgain("/vault/1", "?tab=files"), `/login?next=${encodeURIComponent("/vault/1?tab=files")}`);
  assert.ok(signInAgain("/joined", ""));
});

// Bad input

test("a request body that isn't an object is a plain 400", async () => {
  const { readJson, errorResponse } = await import("../lib/http");
  const post = (body: string) => new Request("http://x", { method: "POST", body });
  for (const body of ["null", "3", "\"a\"", "{", ""]) await assert.rejects(readJson(post(body)), statusOf(BAD_REQUEST), body);
  assert.deepEqual(await readJson(post("{\"a\":1}")), { a: 1 });
  assert.equal(errorResponse(Object.assign(new Error("invalid byte sequence"), { code: "22021" })).status, BAD_REQUEST);
});

test("a password longer than the hash can read is refused", opts, () => {
  const { checkPassword } = lib.accounts;
  assert.equal(checkPassword("a".repeat(BCRYPT_MAX)).length, BCRYPT_MAX);
  assert.throws(() => checkPassword("a".repeat(BCRYPT_MAX + 1)), statusOf(BAD_REQUEST));
  assert.throws(() => checkPassword("ż".repeat(BCRYPT_MAX / 2 + 1)), statusOf(BAD_REQUEST));
});

// Two-step

test("wrong codes count for the person across sign-ins, and a right one clears them", opts, async () => {
  const { accounts, totp } = lib;
  const session = randomUUID();
  const pat = await person(`code-${tag}@example.com`, true);
  await lib.db.query("UPDATE users SET totp_secret = NULL, totp_enabled_at = NULL WHERE id = $1", [pat]);
  const { secret } = await accounts.startTwoStep(pat, "pat");
  const backups = await accounts.confirmTwoStep(pat, session, totp.codeAt(secret, totp.currentStep(Date.now() - STEP_MS)));
  const tryCode = async (code: string) => accounts.finishChallenge(await accounts.startChallenge(pat, other), code);

  await assert.rejects(tryCode("nope"), statusOf(BAD_REQUEST));
  await tryCode(backups[0]);
  const many = await Promise.allSettled(Array.from({ length: MAX_TRIES * 2 }, () => tryCode("nope")));
  const checked = many.filter((r) => r.status === "rejected" && r.reason.status === BAD_REQUEST);
  assert.ok(checked.length <= MAX_TRIES, `${checked.length} codes were checked`);
  await assert.rejects(tryCode(backups[1]), statusOf(TOO_MANY));
});

test("a session from before two-step was turned on can pass the code", opts, async () => {
  const { accounts, totp, db } = lib;
  const pat = await person(`phone-${tag}@example.com`, true);
  await db.query("UPDATE users SET totp_secret = NULL, totp_enabled_at = NULL WHERE id = $1", [pat]);
  const phone = (await db.query<{ token_hash: string }>("SELECT token_hash FROM sessions WHERE user_id = $1", [pat]))[0].token_hash;
  const passed = async () => (await db.query<{ mfa_ok: boolean }>("SELECT mfa_ok FROM sessions WHERE token_hash = $1", [phone]))[0].mfa_ok;
  await assert.rejects(accounts.passTwoStep(pat, phone, "000000"), statusOf(BAD_REQUEST));
  const { secret } = await accounts.startTwoStep(pat, "pat");
  const backups = await accounts.confirmTwoStep(pat, "laptop", totp.codeAt(secret, totp.currentStep(Date.now() - STEP_MS)));
  await assert.rejects(accounts.passTwoStep(pat, phone, "nope"), statusOf(BAD_REQUEST));
  assert.equal(await passed(), false);
  await accounts.passTwoStep(pat, phone, backups[0]);
  assert.equal(await passed(), true);
});

// People between firms, and confirmed emails

test("someone removed from their only firm signs in and accepts a new invite", opts, async () => {
  const { accounts, db } = lib;
  const email = `back-${tag}@example.com`;
  const id = await person(email, true);
  await db.query("DELETE FROM memberships WHERE user_id = $1", [id]);
  // The code step works without a firm.
  const challenge = await accounts.startChallenge(id, null);
  await db.query("UPDATE users SET totp_secret = NULL, backup_codes = $2 WHERE id = $1", [id, [lib.totp.hashBackupCode("aaaaa-bbbbb")]]);
  assert.deepEqual(await accounts.finishChallenge(challenge, "aaaaa-bbbbb"), { userId: id, orgId: null });
  // So does Google.
  assert.deepEqual(await lib.sso.resolveIdentity({ provider: "google", subject: `back-${tag}`, email, emailTrusted: true, name: "P" }), { userId: id, orgId: null });
  const invite = await accounts.createMemberInvite(firm, "Identity firm", { id: owner, name: "Olga" }, { email, name: "", role: "member" }, "http://x");
  await accounts.acceptMemberInvite(invite.link.split("/join/")[1], { id, email }, {});
  assert.equal(await roleIn(firm, id), "member");
});

test("password sign-in works without a firm, and leads to the no-firm page until an invite is accepted", opts, async () => {
  const { db, accounts } = lib;
  const auth = await import("../lib/auth");
  const login = (await import("../app/api/auth/login/route")).POST;
  const join = (await import("../app/api/join/route")).POST;
  const email = `nofirm-${tag}@example.com`;
  const id = await person(email, true);
  await db.query("DELETE FROM memberships WHERE user_id = $1", [id]);
  await db.query("UPDATE users SET totp_secret = NULL, totp_enabled_at = NULL WHERE id = $1", [id]);
  jar.clear();
  assert.equal((await call(login, { email, password: "first-password" })).status, OK);
  assert.equal(await auth.getOrgContext(), null);
  assert.equal((await auth.getSignedIn())?.user.id, id);
  await assert.rejects(auth.requireOrgPage(), /redirect \/no-firm/);
  const invite = await accounts.createMemberInvite(firm, "Identity firm", { id: owner, name: "Olga" }, { email, name: "", role: "member" }, "http://x");
  assert.equal((await call(join, { token: invite.link.split("/join/")[1] })).status, OK);
  assert.equal((await auth.getOrgContext())?.org.id, firm);
});

test("a new person who joins in someone else's browser gets their own session", opts, async () => {
  const auth = await import("../lib/auth");
  const join = (await import("../app/api/join/route")).POST;
  jar.clear();
  await auth.startSession(owner, firm);
  const email = `new-here-${tag}@example.com`;
  const invite = await lib.accounts.createMemberInvite(firm, "Identity firm", { id: owner, name: "Olga" }, { email, name: "", role: "member" }, "http://x");
  assert.equal((await call(join, { token: invite.link.split("/join/")[1], name: "New", password: "a-long-password" })).status, OK);
  assert.equal((await auth.getSignedIn())?.user.email, email);
});

test("requests from a page nobody is using don't count as activity", opts, async () => {
  const auth = await import("../lib/auth");
  const { UNATTENDED_HEADER } = await import("../lib/sign-in-path");
  jar.clear();
  await auth.startSession(owner, firm);
  const session = (await auth.getSignedIn())!.sessionHash;
  await lib.db.query("UPDATE sessions SET last_seen_at = now() - interval '1 hour' WHERE token_hash = $1", [session]);
  const recent = async () => (await lib.db.query("SELECT 1 FROM sessions WHERE token_hash = $1 AND last_seen_at > now() - interval '1 minute'", [session])).length;
  sent = new Headers({ [UNATTENDED_HEADER]: "1" });
  await auth.getOrgContext();
  assert.equal(await recent(), 0);
  sent = new Headers();
  await auth.getOrgContext();
  assert.equal(await recent(), 1);
});

test("SCIM adds an account with an unconfirmed email without its old ways in", opts, async () => {
  const early = `scim-early-${tag}@example.com`;
  const id = await person(early, false);
  assert.equal((await lib.scim.createUser(firm, { userName: early }, base)).id, id);
  assert.deepEqual(await waysIn(id), CLEARED);

  const sure = `scim-sure-${tag}@example.com`;
  const known = await person(sure, true);
  await lib.scim.createUser(firm, { userName: sure }, base);
  assert.deepEqual(await waysIn(known), KEPT, "a confirmed account keeps its password and sessions");
  await assert.rejects(lib.scim.createUser(firm, { userName: sure }, base), statusOf(CONFLICT));
  assert.deepEqual(await waysIn(known), KEPT);
});

test("joining through SSO clears an unconfirmed account once, then confirms it", opts, async () => {
  const { db, sso } = lib;
  const email = `sso-early@${domain}`;
  const id = await person(email, false);
  const google = { provider: "google", subject: `early-${tag}`, email, emailTrusted: true, name: "Pat" };
  // No way to join yet, so nothing changes.
  assert.equal((await sso.resolveIdentity(google)).orgId, other);
  assert.deepEqual(await waysIn(id), KEPT);
  await db.query("UPDATE org_domains SET auto_join = true WHERE domain = $1", [domain]);
  try {
    assert.deepEqual(await sso.resolveIdentity(google), { userId: id, orgId: firm });
  } finally {
    await db.query("UPDATE org_domains SET auto_join = false WHERE domain = $1", [domain]);
  }
  assert.deepEqual(await waysIn(id), CLEARED);
  const confirmed = await db.query("SELECT 1 FROM users WHERE id = $1 AND email_confirmed_at IS NOT NULL", [id]);
  assert.equal(confirmed.length, 1);
  assert.equal((await sso.resolveIdentity(google)).orgId, firm, "the sign-in it used stays linked");
});

test("a reset link and an emailed invite confirm an email; a copied invite link does not", opts, async () => {
  const { db, accounts, passwords } = lib;
  const confirmed = async (email: string) => (await db.query<{ at: Date | null }>("SELECT email_confirmed_at AS at FROM users WHERE email = $1", [email]))[0].at !== null;
  const resetEmail = `reset-${tag}@example.com`;
  const id = await person(resetEmail, false);
  await db.query("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [passwords.hashToken(`r-${tag}`), id]);
  await accounts.resetPassword(`r-${tag}`, "another-password");
  assert.ok(await confirmed(resetEmail));

  for (const emailed of [true, false]) {
    const email = `inv-${emailed}-${tag}@example.com`;
    const invite = await accounts.createMemberInvite(firm, "Identity firm", { id: owner, name: "Olga" }, { email, name: "", role: "member" }, "http://x");
    if (emailed) await db.query("UPDATE member_invites SET emailed = true WHERE id = $1", [invite.id]);
    await accounts.acceptMemberInvite(invite.link.split("/join/")[1], null, { password: "a-long-password" });
    assert.equal(await confirmed(email), emailed);
  }
});

// Single sign-on

test("Microsoft matches by email only from the tenant the firm recorded", opts, async () => {
  const { sso, db } = lib;
  const ownerEmail = `olga@${domain}`;
  account = { claims: claimsFrom(tenant), mail: ownerEmail, id: `ms-${tag}` };
  await assert.rejects(withMicrosoft(), /hasn't set up Microsoft sign-in yet/);
  await assert.rejects(sso.setMsTenant(firm, owner, "contoso"), statusOf(BAD_REQUEST));
  assert.equal(await sso.setMsTenant(firm, owner, ` ${tenant.toUpperCase()} `), tenant);

  account = { ...account, claims: claimsFrom(randomUUID()), id: `ms-far-${tag}` };
  await assert.rejects(withMicrosoft(), /isn't from the Microsoft organization your firm uses/);
  await db.query("UPDATE org_domains SET auto_join = true WHERE domain = $1", [domain]);
  account.mail = `new-person@${domain}`;
  await assert.rejects(withMicrosoft(), statusOf(FORBIDDEN), "no joining from another tenant either");
  assert.equal((await db.query("SELECT 1 FROM users WHERE email = $1", [account.mail])).length, 0);

  account = { claims: claimsFrom(tenant), mail: ownerEmail, id: `ms-${tag}` };
  assert.deepEqual(await withMicrosoft(), { userId: owner, orgId: firm });
  account = { claims: claimsFrom(tenant), mail: `new-person@${domain}`, id: `ms-new-${tag}` };
  assert.equal((await withMicrosoft()).orgId, firm);
  await db.query("UPDATE org_domains SET auto_join = false WHERE domain = $1", [domain]);

  await sso.setMsTenant(firm, owner, "");
  account = { claims: claimsFrom(tenant), mail: ownerEmail, id: `ms-${tag}` };
  assert.equal((await withMicrosoft()).userId, owner, "an account linked before keeps working");
});

test("a Microsoft answer with the wrong audience, issuer, date or no tenant is refused", opts, async () => {
  const good = claimsFrom(tenant);
  const bad = [{ ...good, aud: "another-app" }, { ...good, iss: `https://login.microsoftonline.com/${randomUUID()}/v2.0` }, { ...good, exp: Date.now() / SECOND_MS - HOUR_S }, { ...good, tid: undefined }];
  for (const claims of bad) {
    account = { claims, mail: `olga@${domain}`, id: `ms-${tag}` };
    await assert.rejects(withMicrosoft(), /could not be checked/);
  }
});

test("SAML lets in members and invited people, and new people only when the firm allows it", opts, async () => {
  const { sso, db, accounts } = lib;
  const idp = makeIdp();
  await sso.saveSamlConfig(firm, owner, { metadata: idp.metadata });
  const signIn = (email: string) => sso.finishSaml(firm, idp.response({ email, audience: sso.spEntityId(firm), acs: sso.spAcsUrl(firm) }));
  assert.equal((await signIn(`olga@${domain}`)).userId, owner);
  await assert.rejects(signIn(`walk-in@${domain}`), /not a member of this firm yet/);
  assert.equal((await db.query("SELECT 1 FROM users WHERE email = $1", [`walk-in@${domain}`])).length, 0);

  const invited = `invited@${domain}`;
  await accounts.createMemberInvite(firm, "Identity firm", { id: owner, name: "Olga" }, { email: invited, name: "", role: "admin" }, "http://x");
  const joined = await signIn(invited);
  assert.equal(await roleIn(firm, joined.userId), "admin");
  assert.equal((await accounts.listInvites(firm)).length, 0);

  await db.query("UPDATE org_domains SET auto_join = true WHERE domain = $1", [domain]);
  assert.equal(await roleIn(firm, (await signIn(`walk-in@${domain}`)).userId), "member");
  await db.query("UPDATE org_domains SET auto_join = false WHERE domain = $1", [domain]);
});

test("a firm that requires SSO keeps at least one verified domain", opts, async () => {
  const { sso, db } = lib;
  await sso.setRequireSso(firm, owner, true, true, owner);
  const [only] = await sso.listDomains(firm);
  await assert.rejects(sso.removeDomain(firm, owner, only.id), /needs a verified domain/);
  const spare = (await db.query<{ id: string }>("INSERT INTO org_domains (org_id, domain, token, verified_at) VALUES ($1, $2, 'x', now()) RETURNING id", [firm, `spare-${tag}.com`]))[0];
  await sso.removeDomain(firm, owner, spare.id);
  await sso.setRequireSso(firm, owner, false, false, null);
  assert.equal((await sso.listDomains(firm)).length, 1);
  for (const nobody of ["", undefined, "abc"]) await assert.rejects(sso.setRequireSso(firm, owner, true, true, nobody), statusOf(BAD_REQUEST));
});

// SCIM

test("SCIM changes a last name and an email on the firm's domain, and says no to other emails", opts, async () => {
  const { scim, db } = lib;
  const user = await scim.createUser(firm, { userName: `rae@${domain}`, name: { givenName: "Rae", familyName: "Old" } }, base);
  const patch = (path: string, value: unknown) => scim.patchUser(firm, user.id, { Operations: [{ op: "Replace", path, value }] }, base);
  assert.equal((await patch("name.familyName", "New")).displayName, "Rae New");
  assert.equal((await patch("userName", `rae.new@${domain}`)).userName, `rae.new@${domain}`);
  await assert.rejects(patch("userName", "rae@elsewhere.test"), statusOf(BAD_REQUEST));
  await assert.rejects(patch("userName", `olga@${domain}`), statusOf(CONFLICT));
  await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [other, user.id]);
  await assert.rejects(scim.replaceUser(firm, user.id, { userName: `rae@${domain}` }, base), /another firm/);
  assert.equal((await scim.getUser(firm, user.id, base)).userName, `rae.new@${domain}`);
});

test("SCIM refuses inactive new users and broken bodies with a 400", opts, async () => {
  const { scim } = lib;
  await assert.rejects(scim.createUser(firm, { userName: `off@${domain}`, active: "False" }, base), statusOf(BAD_REQUEST));
  for (const body of ["null", "x", "[]"]) await assert.rejects(scim.scimBody(new Request("http://x", { method: "POST", body })), statusOf(BAD_REQUEST));
  const res = await scim.createUser(firm, { userName: "a\u0000b@example.com" }, base).catch(scim.scimErrorResponse);
  assert.equal((res as Response).status, BAD_REQUEST);
});
