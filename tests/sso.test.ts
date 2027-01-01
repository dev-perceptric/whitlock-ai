// Single sign-on: domains, Google and Microsoft accounts, SAML responses, require SSO and SCIM.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const BAD_REQUEST = 400;
const UNAUTHORIZED = 401;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const PAYMENT_REQUIRED = 402;
const CONFLICT = 409;
const TAG_LEN = 8;
const EXPIRED_MINUTES = -10;

process.env.APP_URL = "http://localhost:3100";

const require = createRequire(import.meta.url);
type Idp = { entityId: string; metadata: string; certBody: string; response: (o: { email: string; name?: string; audience: string; acs: string; minutes?: number }) => string };
const { makeIdp } = require("./helpers/fake-idp.cjs") as { makeIdp: (entityId?: string) => Idp };

const tag = randomUUID().slice(0, TAG_LEN);
const firm = randomUUID();
const rival = randomUUID();
const owner = randomUUID();
const domain = `firm-${tag}.com`;
const rivalDomain = `rival-${tag}.com`;
const ownerEmail = `olive@${domain}`;
const created: string[] = [];

type Lib = { db: typeof import("../lib/db"); sso: typeof import("../lib/sso"); scim: typeof import("../lib/scim"); passwords: typeof import("../lib/passwords") };
let lib: Lib;
let idp: Idp;

const statusOf = (status: number) => (e: { status?: number }) => e.status === status;
const scimReq = (token: string) => new Request("http://x/api/scim/v2/Users", { headers: { Authorization: `Bearer ${token}` } });

async function verified(orgId: string, d: string, autoJoin = false) {
  await lib.db.query("INSERT INTO org_domains (org_id, domain, token, verified_at, auto_join) VALUES ($1, $2, 'x', now(), $3)", [orgId, d, autoJoin]);
}

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = { db: await import("../lib/db"), sso: await import("../lib/sso"), scim: await import("../lib/scim"), passwords: await import("../lib/passwords") };
  idp = makeIdp();
  const { query } = lib.db;
  await query("INSERT INTO organizations (id, name) VALUES ($1, 'SSO firm'), ($2, 'Rival firm')", [firm, rival]);
  await query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Olive', 'x')", [owner, ownerEmail]);
  await query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner')", [firm, owner]);
});

after(async () => {
  if (!url) return;
  const { query, getPool } = lib.db;
  await query("DELETE FROM organizations WHERE id = ANY($1)", [[firm, rival]]);
  await query("DELETE FROM users WHERE id = $1 OR email LIKE $2 OR email LIKE $3 OR id = ANY($4)", [owner, `%@${domain}`, `%${tag}%`, created]);
  await getPool().end();
});

test("domains: public email services and bad names are refused; no record, no verify", opts, async () => {
  assert.throws(() => lib.sso.checkDomain("gmail.com"), statusOf(BAD_REQUEST));
  assert.throws(() => lib.sso.checkDomain("not a domain"), statusOf(BAD_REQUEST));
  assert.equal(lib.sso.checkDomain(" @Smith-Law.CO.uk "), "smith-law.co.uk");
  const d = await lib.sso.addDomain(firm, owner, domain);
  assert.ok(d.token.startsWith("whitlock-verify="));
  await assert.rejects(lib.sso.verifyDomain(firm, owner, d.id), statusOf(BAD_REQUEST));
  await lib.db.query("UPDATE org_domains SET verified_at = now() WHERE id = $1", [d.id]);
  await assert.rejects(lib.sso.addDomain(rival, owner, domain), statusOf(CONFLICT));
  await assert.rejects(lib.sso.setAutoJoin(rival, owner, d.id, true), statusOf(BAD_REQUEST));
  await lib.sso.setAutoJoin(firm, owner, d.id, true);
});

test("Google links a trusted email; Microsoft needs a verified domain and the firm's own tenant", opts, async () => {
  const google = { provider: "google", subject: `g-${tag}`, email: ownerEmail, emailTrusted: true, name: "Olive" };
  assert.deepEqual(await lib.sso.resolveIdentity(google), { userId: owner, orgId: firm });
  const again = await lib.sso.resolveIdentity({ ...google, email: `changed-${tag}@example.com`, emailTrusted: false });
  assert.equal(again.userId, owner);

  const stranger = { provider: "microsoft", subject: `m-${tag}`, email: `ann@unclaimed-${tag}.com`, emailTrusted: false, name: "Ann" };
  await assert.rejects(lib.sso.resolveIdentity(stranger), statusOf(FORBIDDEN));
  const tenant = randomUUID();
  const work = { provider: "microsoft", subject: `m2-${tag}`, email: ownerEmail, emailTrusted: false, name: "Olive", tenant };
  await assert.rejects(lib.sso.resolveIdentity(work), statusOf(FORBIDDEN), "a verified domain alone is not enough");
  await lib.sso.setMsTenant(firm, owner, tenant);
  assert.equal((await lib.sso.resolveIdentity(work)).userId, owner, "the firm's own tenant makes the Microsoft email trusted");

  const newcomer = await lib.sso.resolveIdentity({ provider: "microsoft", subject: `m3-${tag}`, email: `ned@${domain}`, emailTrusted: false, name: "Ned", tenant });
  created.push(newcomer.userId);
  assert.equal(newcomer.orgId, firm);
  const role = await lib.db.query<{ role: string }>("SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2", [firm, newcomer.userId]);
  assert.equal(role[0].role, "member");
});

test("SAML metadata is read, and bad certificates are refused", opts, async () => {
  const parsed = lib.sso.parseIdpMetadata(idp.metadata);
  assert.equal(parsed.entityId, idp.entityId);
  assert.equal(parsed.ssoUrl, "http://localhost:9300/saml/sso");
  assert.equal(parsed.certificate, idp.certBody);
  await assert.rejects(lib.sso.saveSamlConfig(firm, owner, { ssoUrl: "https://idp.test/sso", certificate: "not a cert" }), statusOf(BAD_REQUEST));
  await assert.rejects(lib.sso.saveSamlConfig(firm, owner, { ssoUrl: "ftp://idp.test", certificate: idp.certBody }), statusOf(BAD_REQUEST));
  await lib.sso.saveSamlConfig(firm, owner, { metadata: idp.metadata });
  const start = await lib.sso.samlStartUrl(firm, "/vault");
  assert.ok(start.startsWith("http://localhost:9300/saml/sso?SAMLRequest="));
  assert.ok(start.includes("RelayState=%2Fvault"));
  assert.deepEqual(await lib.sso.findSso(`x@${domain}`), { orgId: firm });
  assert.equal(await lib.sso.findSso(`x@${rivalDomain}`), null);
});

test("SAML: a signed response signs in once; changed, late or foreign ones are refused", opts, async () => {
  const where = { audience: lib.sso.spEntityId(firm), acs: lib.sso.spAcsUrl(firm) };
  const good = idp.response({ email: `sue@${domain}`, name: "Sue Saml", ...where });
  const signedIn = await lib.sso.finishSaml(firm, good);
  created.push(signedIn.userId);
  assert.equal(signedIn.orgId, firm);
  await assert.rejects(lib.sso.finishSaml(firm, good), statusOf(FORBIDDEN), "replay");

  const xml = Buffer.from(idp.response({ email: `sue@${domain}`, ...where }), "base64").toString();
  const changed = Buffer.from(xml.replace(`sue@${domain}`, ownerEmail).replace(`sue@${domain}`, ownerEmail)).toString("base64");
  await assert.rejects(lib.sso.finishSaml(firm, changed), statusOf(FORBIDDEN), "tampered");

  await assert.rejects(lib.sso.finishSaml(firm, idp.response({ email: `sue@${domain}`, ...where, minutes: EXPIRED_MINUTES })), statusOf(FORBIDDEN), "expired");
  await assert.rejects(lib.sso.finishSaml(firm, idp.response({ email: `sue@${domain}`, audience: "https://other.app", acs: where.acs })), statusOf(FORBIDDEN), "audience");
  await assert.rejects(lib.sso.finishSaml(firm, idp.response({ email: `eve@${rivalDomain}`, ...where })), statusOf(FORBIDDEN), "domain");

  const other = makeIdp();
  await assert.rejects(lib.sso.finishSaml(firm, other.response({ email: `sue@${domain}`, ...where })), statusOf(FORBIDDEN), "wrong signer");
});

test("require SSO needs a verified domain, an SSO session and an owner break-glass", opts, async () => {
  await assert.rejects(lib.sso.setRequireSso(rival, owner, true, true, owner), statusOf(BAD_REQUEST));
  await assert.rejects(lib.sso.setRequireSso(firm, owner, false, true, owner), statusOf(BAD_REQUEST));
  await assert.rejects(lib.sso.setRequireSso(firm, owner, true, true, randomUUID()), statusOf(BAD_REQUEST));
  const member = created[0];
  await lib.db.query("INSERT INTO sessions (token_hash, user_id, active_org, expires_at) VALUES ($1, $2, $3, now() + interval '1 day')", [`pw-${tag}`, member, firm]);
  await lib.db.query("INSERT INTO sessions (token_hash, user_id, active_org, expires_at, sso) VALUES ($1, $2, $3, now() + interval '1 day', true)", [`sso-${tag}`, member, firm]);
  const s = await lib.sso.setRequireSso(firm, owner, true, true, owner);
  assert.equal(s.require_sso, true);
  const left = await lib.db.query<{ token_hash: string }>("SELECT token_hash FROM sessions WHERE user_id = $1", [member]);
  assert.deepEqual(
    left.map((r) => r.token_hash),
    [`sso-${tag}`],
  );
  assert.equal(await lib.sso.passwordBlocked(member, firm), true);
  assert.equal(await lib.sso.passwordBlocked(owner, firm), false);
  await lib.sso.setRequireSso(firm, owner, false, false, null);
  assert.equal(await lib.sso.passwordBlocked(member, firm), false);
});

test("SCIM: token, create, find, rename, remove", opts, async () => {
  await assert.rejects(lib.scim.scimOrg(scimReq("nope")), statusOf(UNAUTHORIZED));
  const token = await lib.sso.newScimToken(firm, owner);
  assert.equal(await lib.scim.scimOrg(scimReq(token)), firm);
  const base = "http://x/scim";
  const email = `rita-${tag}@example.com`;
  const user = await lib.scim.createUser(firm, { userName: email, name: { givenName: "Rita", familyName: "Ross" } }, base);
  created.push(user.id);
  assert.equal(user.displayName, "Rita Ross");
  await assert.rejects(lib.scim.createUser(firm, { userName: email }, base), statusOf(CONFLICT));
  const found = await lib.scim.listUsers(firm, new URL(`http://x?filter=${encodeURIComponent(`userName eq "${email.toUpperCase()}"`)}`), base);
  assert.equal(found.totalResults, 1);
  await assert.rejects(lib.scim.listUsers(firm, new URL("http://x?filter=name%20co%20%22a%22"), base), statusOf(BAD_REQUEST));
  const renamed = await lib.scim.patchUser(firm, user.id, { Operations: [{ op: "Replace", path: "displayName", value: "Rita R" }] }, base);
  assert.equal(renamed.displayName, "Rita R");
  await lib.db.query("INSERT INTO sessions (token_hash, user_id, active_org, expires_at) VALUES ($1, $2, $3, now() + interval '1 day')", [`scim-${tag}`, user.id, firm]);
  const gone = await lib.scim.patchUser(firm, user.id, { Operations: [{ op: "Replace", path: "active", value: "False" }] }, base);
  assert.equal(gone.active, false);
  await assert.rejects(lib.scim.getUser(firm, user.id, base), statusOf(NOT_FOUND));
  assert.equal((await lib.db.query("SELECT 1 FROM sessions WHERE user_id = $1", [user.id])).length, 0);
  await assert.rejects(lib.scim.removeUser(firm, owner), statusOf(BAD_REQUEST));
  await lib.sso.revokeScimToken(firm, owner);
  await assert.rejects(lib.scim.scimOrg(scimReq(token)), statusOf(UNAUTHORIZED));
});

test("a full trial takes nobody new from SCIM or single sign-on, and its members still sign in", opts, async () => {
  const { query } = lib.db;
  const full = randomUUID();
  const fullDomain = `full-${tag}.com`;
  const mail = (n: number) => `p${n}@${fullDomain}`;
  const google = (email: string) => ({ provider: "google" as const, subject: `g-${email}`, email, emailTrusted: true, name: "P" });
  await query("INSERT INTO organizations (id, name) VALUES ($1, 'Full firm')", [full]);
  await verified(full, fullDomain, true);
  process.env.STRIPE_SECRET_KEY = "sk_test_x";
  try {
    for (const n of [1, 2, 3, 4]) created.push((await lib.scim.createUser(full, { userName: mail(n) }, "http://x")).id);
    const both = await Promise.allSettled([lib.scim.createUser(full, { userName: mail(5) }, "http://x"), lib.sso.resolveIdentity(google(mail(6)))]);
    assert.equal(both.filter((r) => r.status === "fulfilled").length, 1, "two at once for the last place: one gets it");
    await assert.rejects(lib.scim.createUser(full, { userName: mail(7) }, "http://x"), statusOf(PAYMENT_REQUIRED));
    await assert.rejects(lib.scim.createUser(full, { userName: mail(1) }, "http://x"), statusOf(CONFLICT));
    await assert.rejects(lib.sso.resolveIdentity(google(mail(7))), /free trial covers up to 5 people/);
    assert.equal((await query("SELECT 1 FROM users WHERE email = $1", [mail(7)])).length, 0);
    assert.equal((await lib.sso.resolveIdentity(google(mail(1)))).orgId, full);

    // Someone who is in another firm opens that one.
    const elsewhere = randomUUID();
    created.push(elsewhere);
    await query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'E', 'x')", [elsewhere, mail(8)]);
    await query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [rival, elsewhere]);
    assert.equal((await lib.sso.resolveIdentity(google(mail(8)))).orgId, rival);

    await query("UPDATE organizations SET billing_status = 'active' WHERE id = $1", [full]);
    assert.equal((await lib.sso.resolveIdentity(google(mail(7)))).orgId, full);
  } finally {
    delete process.env.STRIPE_SECRET_KEY;
    await query("DELETE FROM organizations WHERE id = $1", [full]);
    await query("DELETE FROM users WHERE email LIKE $1", [`%@${fullDomain}`]);
  }
});
