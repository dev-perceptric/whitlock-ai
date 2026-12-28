// Account security: two-step codes, sign-in limits, password reset, invites and sessions.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const KEY_BYTES = 32;
const BAD_REQUEST = 400;
const UNAUTHORIZED = 401;
const CONFLICT = 409;
const TOO_MANY = 429;
const PAYMENT_REQUIRED = 402;
const TRIAL_PEOPLE = 5;
const MAX_FAILS = 5;
const MAX_TRIES = 5;
const SECOND_MS = 1000;
const STEP_MS = 30_000;
const BACKUP_COUNT = 10;
const TAG_LEN = 8;
const FAR_STEPS = 3;
const HALF_CODE = 3;
/** RFC 6238 appendix B times (seconds) and their SHA-1 codes, cut to 6 digits. */
const RFC_VECTORS: [number, string][] = [
  [59, "287082"],
  [1_111_111_109, "081804"],
  [1_234_567_890, "005924"],
];

process.env.CONNECTOR_KEY = randomBytes(KEY_BYTES).toString("hex");

const org = randomUUID();
const other = randomUUID();
const alice = randomUUID();
const bob = randomUUID();
const tag = randomUUID().slice(0, TAG_LEN);
const aliceEmail = `alice-${tag}@example.com`;
const bobEmail = `bob-${tag}@example.com`;
const newEmail = `new-${tag}@example.com`;

type Lib = {
  db: typeof import("../lib/db");
  accounts: typeof import("../lib/accounts");
  totp: typeof import("../lib/totp");
  rate: typeof import("../lib/ratelimit");
  passwords: typeof import("../lib/passwords");
};
let lib: Lib;

const statusOf = (status: number) => (e: { status?: number }) => e.status === status;

/** The 6-digit code for a secret at a moment, as an authenticator app shows it. */
const codeNow = (secret: string, now = Date.now()) => lib.totp.codeAt(secret, lib.totp.currentStep(now));

async function addSession(userId: string, orgId: string): Promise<string> {
  const hash = lib.passwords.hashToken(randomUUID());
  await lib.db.query("INSERT INTO sessions (token_hash, user_id, active_org, expires_at, user_agent, ip) VALUES ($1, $2, $3, now() + interval '1 day', $4, '10.0.0.1')", [
    hash,
    userId,
    orgId,
    "Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/120 Safari/537",
  ]);
  return hash;
}

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    accounts: await import("../lib/accounts"),
    totp: await import("../lib/totp"),
    rate: await import("../lib/ratelimit"),
    passwords: await import("../lib/passwords"),
  };
  const { query } = lib.db;
  await query("INSERT INTO organizations (id, name) VALUES ($1, 'Secure firm'), ($2, 'Other firm')", [org, other]);
  const hash = await lib.passwords.hashPassword("old-password-1");
  await query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Alice', $4), ($3, $5, 'Bob', $4)", [alice, aliceEmail, bob, hash, bobEmail]);
  await query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member'), ($4, $3, 'member')", [org, alice, bob, other]);
});

after(async () => {
  if (!url) return;
  const { query, getPool } = lib.db;
  await query("DELETE FROM login_attempts WHERE key LIKE $1", [`%${tag}%`]);
  await query("DELETE FROM organizations WHERE id = ANY($1)", [[org, other]]);
  await query("DELETE FROM users WHERE email = ANY($1)", [[aliceEmail, bobEmail, newEmail]]);
  await getPool().end();
});

test("TOTP matches the RFC 6238 test vectors", opts, () => {
  const secret = lib.totp.base32Encode(Buffer.from("12345678901234567890"));
  RFC_VECTORS.map(([t, code]) => assert.equal(lib.totp.codeAt(secret, lib.totp.currentStep(t * SECOND_MS)), code));
  assert.equal(lib.totp.base32Decode(secret).toString(), "12345678901234567890");
});

test("a code works once, allows one step of clock drift, and takes spaces", opts, () => {
  const secret = lib.totp.newSecret();
  const now = Date.now();
  const code = codeNow(secret, now);
  const step = lib.totp.verifyCode(secret, `${code.slice(0, HALF_CODE)} ${code.slice(HALF_CODE)}`, null, now);
  assert.ok(step !== null);
  assert.equal(lib.totp.verifyCode(secret, code, step, now), null);
  assert.ok(lib.totp.verifyCode(secret, codeNow(secret, now - STEP_MS), null, now) !== null);
  assert.equal(lib.totp.verifyCode(secret, codeNow(secret, now - FAR_STEPS * STEP_MS), null, now), null);
  assert.equal(lib.totp.verifyCode(secret, "000000x", null, now), null);
  const backups = lib.totp.newBackupCodes();
  assert.equal(backups.length, BACKUP_COUNT);
  assert.equal(new Set(backups).size, BACKUP_COUNT);
});

test("sign-in limits block after five failures and clear on success", opts, async () => {
  const keys = lib.rate.signInKeys(`limit-${tag}@example.com`, `ip-${tag}`);
  await lib.rate.checkLimit(keys);
  await Promise.all(Array.from({ length: MAX_FAILS }, () => lib.rate.recordFailure(keys)));
  await assert.rejects(lib.rate.checkLimit(keys), statusOf(TOO_MANY));
  await lib.rate.checkLimit([keys[1]]);
  await lib.rate.clearFailures(keys);
  await lib.rate.checkLimit(keys);
  const ip = lib.rate.clientIp(new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" }));
  assert.equal(ip, "2.2.2.2");
  assert.equal(lib.rate.clientIp(new Headers({ "x-real-ip": "3.3.3.3", "x-forwarded-for": "1.1.1.1" })), "3.3.3.3");
});

test("password reset: link works once, ends every session, wrong email says nothing", opts, async () => {
  const session = await addSession(bob, org);
  const logged: string[] = [];
  const log = console.log;
  console.log = (...args: unknown[]) => logged.push(args.join(" "));
  try {
    await lib.accounts.requestReset(bobEmail, "http://x");
    await lib.accounts.requestReset(`nobody-${tag}@example.com`, "http://x");
  } finally {
    console.log = log;
  }
  const links = logged.filter((l) => l.includes("/reset/"));
  assert.equal(links.length, 1);
  const token = links[0].split("/reset/")[1].trim();
  await assert.rejects(lib.accounts.resetPassword(token, "short"), statusOf(BAD_REQUEST));
  await lib.accounts.resetPassword(token, "new-password-2");
  await assert.rejects(lib.accounts.resetPassword(token, "new-password-3"), statusOf(BAD_REQUEST));
  const left = await lib.db.query("SELECT 1 FROM sessions WHERE token_hash = $1", [session]);
  assert.equal(left.length, 0);
  const row = await lib.db.query<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [bob]);
  assert.ok(await lib.passwords.verifyPassword("new-password-2", row[0].password_hash));
});

test("change password checks the current one and keeps this session only", opts, async () => {
  const keep = await addSession(alice, org);
  const drop = await addSession(alice, org);
  const verify = lib.passwords.verifyPassword;
  await assert.rejects(lib.accounts.changePassword(alice, keep, "wrong", "another-pass-4", verify), statusOf(BAD_REQUEST));
  await lib.accounts.changePassword(alice, keep, "old-password-1", "another-pass-4", verify);
  const rows = await lib.db.query<{ token_hash: string }>("SELECT token_hash FROM sessions WHERE user_id = $1", [alice]);
  assert.deepEqual(
    rows.map((r) => r.token_hash),
    [keep],
  );
  assert.notEqual(keep, drop);
});

test("invites: new person joins with a password; existing account must be signed in", opts, async () => {
  const inviter = { id: alice, name: "Alice" };
  const fresh = await lib.accounts.createMemberInvite(org, "Secure firm", inviter, { email: newEmail, name: "Nina", role: "admin" }, "http://x");
  assert.equal(fresh.emailed, false);
  const token = fresh.link.split("/join/")[1];
  const peek = await lib.accounts.peekMemberInvite(token);
  assert.equal(peek?.firmName, "Secure firm");
  assert.equal(peek?.hasAccount, false);
  const joined = await lib.accounts.acceptMemberInvite(token, null, { name: "Nina N", password: "nina-password" });
  assert.equal(joined.orgId, org);
  const role = await lib.db.query<{ role: string }>("SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2", [org, joined.userId]);
  assert.equal(role[0].role, "admin");
  await assert.rejects(lib.accounts.acceptMemberInvite(token, null, { password: "x-password" }), statusOf(BAD_REQUEST));
  await assert.rejects(lib.accounts.createMemberInvite(org, "Secure firm", inviter, { email: bobEmail, name: "", role: "member" }, "http://x"), statusOf(CONFLICT));

  const toOther = await lib.accounts.createMemberInvite(other, "Other firm", inviter, { email: aliceEmail, name: "", role: "member" }, "http://x");
  const otherToken = toOther.link.split("/join/")[1];
  await assert.rejects(lib.accounts.acceptMemberInvite(otherToken, { id: bob, email: bobEmail }, {}), statusOf(UNAUTHORIZED));
  const again = await lib.accounts.createMemberInvite(other, "Other firm", inviter, { email: aliceEmail, name: "", role: "member" }, "http://x");
  assert.equal(again.id, toOther.id);
  assert.equal(await lib.accounts.peekMemberInvite(otherToken), null);
  const list = await lib.accounts.listInvites(other);
  assert.equal(list.length, 1);
  await lib.accounts.cancelInvite(other, alice, again.id);
  assert.equal((await lib.accounts.listInvites(other)).length, 0);
});

test("a trial holds 5 people, counting open invites, until the firm picks a plan", opts, async () => {
  const { query } = lib.db;
  const firm = randomUUID();
  const inviter = { id: alice, name: "Alice" };
  const email = (n: number) => `seat${n}-${tag}@example.com`;
  const invite = (n: number) => lib.accounts.createMemberInvite(firm, "Small firm", inviter, { email: email(n), name: "", role: "member" }, "http://x");
  const join = (i: { link: string }) => lib.accounts.acceptMemberInvite(i.link.split("/join/")[1], null, { password: "a-long-password" });
  const members = async () => (await query("SELECT 1 FROM memberships WHERE org_id = $1", [firm])).length;
  const status = (s: string) => query("UPDATE organizations SET billing_status = $2 WHERE id = $1", [firm, s]);
  await query("INSERT INTO organizations (id, name) VALUES ($1, 'Small firm')", [firm]);
  await query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner')", [firm, alice]);
  process.env.STRIPE_SECRET_KEY = "sk_test_x";
  try {
    const first = [await invite(1), await invite(2), await invite(3)];
    // Two at once for the last place: one gets it.
    const race = await Promise.allSettled([invite(4), invite(5)]);
    assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
    await assert.rejects(invite(6), (e: { status?: number; message: string }) => e.status === PAYMENT_REQUIRED && e.message.includes("choose a plan"));

    first[2] = await invite(3); // sending an open one again is fine
    await Promise.all(first.map(join));
    assert.equal(await members(), TRIAL_PEOPLE - 1, "an invite is not counted twice when it is used");
    await query("UPDATE member_invites SET expires_at = now() - interval '1 day' WHERE org_id = $1", [firm]);
    const late = await invite(7); // an expired invite holds no place
    await assert.rejects(invite(6), statusOf(PAYMENT_REQUIRED));

    // Over 5 already, as firms from before the limit can be: everyone stays, nobody is added.
    await query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [firm, bob]);
    await assert.rejects(join(late), statusOf(PAYMENT_REQUIRED));
    assert.equal(await members(), TRIAL_PEOPLE);
    assert.equal((await query("SELECT 1 FROM users WHERE email = $1", [email(7)])).length, 0, "a refused person leaves no account behind");
    await query("UPDATE organizations SET trial_ends_at = now() - interval '1 day' WHERE id = $1", [firm]);
    await assert.rejects(join(late), statusOf(PAYMENT_REQUIRED), "the limit stays after the trial ends");

    await status("active");
    await join(late); // the same link works once there is a plan
    await invite(6);
    assert.equal(await members(), TRIAL_PEOPLE + 1);

    await status("trialing");
    delete process.env.STRIPE_SECRET_KEY;
    await invite(8); // no billing on this server, no limit
  } finally {
    delete process.env.STRIPE_SECRET_KEY;
    await query("DELETE FROM organizations WHERE id = $1", [firm]);
    await query("DELETE FROM users WHERE email LIKE $1", [`seat%-${tag}@example.com`]);
  }
});

test("two-step: set up, sign in with a code or backup code, limits wrong tries", opts, async () => {
  const session = await addSession(bob, org);
  const { secret } = await lib.accounts.startTwoStep(bob, bobEmail);
  assert.equal(await lib.accounts.needsCode(bob), false);
  await assert.rejects(lib.accounts.confirmTwoStep(bob, session, "000000"), statusOf(BAD_REQUEST));
  const backups = await lib.accounts.confirmTwoStep(bob, session, codeNow(secret, Date.now() - STEP_MS));
  assert.equal(backups.length, BACKUP_COUNT);
  assert.equal(await lib.accounts.needsCode(bob), true);
  const ok = await lib.db.query<{ mfa_ok: boolean }>("SELECT mfa_ok FROM sessions WHERE token_hash = $1", [session]);
  assert.equal(ok[0].mfa_ok, true);

  const challenge = await lib.accounts.startChallenge(bob, org);
  const signedIn = await lib.accounts.finishChallenge(challenge, codeNow(secret));
  assert.deepEqual(signedIn, { userId: bob, orgId: org });
  await assert.rejects(lib.accounts.finishChallenge(challenge, codeNow(secret)), statusOf(UNAUTHORIZED));

  const viaBackup = await lib.accounts.startChallenge(bob, org);
  await lib.accounts.finishChallenge(viaBackup, backups[0]);
  const reuse = await lib.accounts.startChallenge(bob, org);
  await assert.rejects(lib.accounts.finishChallenge(reuse, backups[0]), statusOf(BAD_REQUEST));
  const status = await lib.accounts.twoStepStatus(bob);
  assert.equal(status.backupLeft, BACKUP_COUNT - 1);

  const guess = await lib.accounts.startChallenge(bob, org);
  await Promise.all(Array.from({ length: MAX_TRIES }, () => assert.rejects(lib.accounts.finishChallenge(guess, "999999x"))));
  await assert.rejects(lib.accounts.finishChallenge(guess, backups[1]), statusOf(TOO_MANY));

  await lib.db.query("UPDATE organizations SET require_mfa = true WHERE id = $1", [org]);
  await assert.rejects(lib.accounts.disableTwoStep(bob, backups[2]), statusOf(BAD_REQUEST));
  await lib.db.query("UPDATE organizations SET require_mfa = false WHERE id = $1", [org]);
  await lib.accounts.disableTwoStep(bob, backups[2]);
  assert.equal(await lib.accounts.needsCode(bob), false);
});

test("sessions list shows devices and can end one by its short id", opts, async () => {
  const mine = await addSession(alice, org);
  const phone = await addSession(alice, org);
  const list = await lib.accounts.listSessions(alice, mine);
  const current = list.filter((s) => s.current);
  assert.equal(current.length, 1);
  assert.equal(current[0].device, "Chrome on Mac");
  assert.ok(list.every((s) => !s.id.includes(phone) && !s.id.includes(mine)));
  const target = list.find((s) => !s.current && s.kind === "web");
  assert.ok(target);
  await lib.accounts.endSessionById(alice, target.id);
  await assert.rejects(lib.accounts.endSessionById(bob, list[0].id));
  assert.equal((await lib.accounts.listSessions(alice, mine)).length, list.length - 1);
  await lib.accounts.endAllSessions(alice, org, mine);
  const rest = await lib.accounts.listSessions(alice, mine);
  assert.deepEqual(
    rest.map((s) => s.current),
    [true],
  );
});
