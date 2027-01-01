import "server-only";
import { queueSeatSync, TRIAL_FULL, TRIAL_FULL_JOINING, trialFull } from "./billing";
import crypto from "node:crypto";
import QRCode from "qrcode";
import { query, withOrg, withTx, type Db } from "./db";
import { audit } from "./audit";
import { BAD_REQUEST, HttpError, notFound } from "./errors";
import { hashPassword, hashToken, normalizeEmail } from "./passwords";
import { escapeHtml, sendEmail } from "./email";
import { clearFailures, takeTry } from "./ratelimit";
import { open, seal, secretsReady } from "./secretbox";
import { hashBackupCode, newBackupCodes, newSecret, otpauthUrl, verifyCode } from "./totp";

const TOKEN_BYTES = 32;
const HOUR_MS = 3_600_000;
const HOURS_PER_DAY = 24;
const DAY_MS = HOURS_PER_DAY * HOUR_MS;
const NAME_MAX = 120;
const QR_WIDTH = 200;
const RESET_HOURS = 1;
const INVITE_DAYS = 7;
const CHALLENGE_MINUTES = 10;
const MINUTE_MS = 60_000;
const MAX_CODE_TRIES = 5;
export const MIN_PASSWORD = 8;
/** bcrypt reads only the first 72 bytes of a password, so a longer one would match on its start alone. */
const MAX_PASSWORD_BYTES = 72;
const UNAUTHORIZED = 401;
const CONFLICT = 409;
const TOO_MANY = 429;
const PAYMENT_REQUIRED = 402;

// Accepts a plain email. Matches "a@b.co"; rejects "a@b" and "a b@c.d".
// https://regex101.com/?regex=%5E%5B%5E%5Cs%40%5D%2B%40%5B%5E%5Cs%40%5D%2B%5C.%5B%5E%5Cs%40%5D%2B%24&testString=a%40b.co
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const newToken = () => crypto.randomBytes(TOKEN_BYTES).toString("base64url");

export { appUrl } from "./app-url";

export function checkPassword(password: unknown): string {
  const p = typeof password === "string" ? password : "";
  if (p.length < MIN_PASSWORD) throw new HttpError(BAD_REQUEST, `Password must be at least ${MIN_PASSWORD} characters.`);
  if (Buffer.byteLength(p) > MAX_PASSWORD_BYTES) {
    throw new HttpError(BAD_REQUEST, `That password is too long. Use up to ${MAX_PASSWORD_BYTES} characters, or fewer if it has accents, emoji or a non-Latin alphabet.`);
  }
  return p;
}

export function checkEmail(value: unknown): string {
  const email = normalizeEmail(typeof value === "string" ? value : "");
  if (!EMAIL_RE.test(email)) throw new HttpError(BAD_REQUEST, "Enter a valid email.");
  return email;
}

/** End every web session and Word sign-in for a person (optionally in one firm only). */
export async function endAllSessions(userId: string, orgId?: string, keepSession?: string): Promise<void> {
  if (orgId) {
    await query("DELETE FROM sessions WHERE user_id = $1 AND active_org = $2 AND token_hash <> $3", [userId, orgId, keepSession ?? ""]);
    await query("DELETE FROM addin_tokens WHERE user_id = $1 AND org_id = $2", [userId, orgId]);
    return;
  }
  await query("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2", [userId, keepSession ?? ""]);
  await query("DELETE FROM addin_tokens WHERE user_id = $1", [userId]);
}

/** A password nobody knows, for accounts that only sign in through SSO. */
export const unusablePassword = () => hashPassword(newToken());

/**
 * A firm is adding an account whose email was never confirmed. Whoever made the account may not be the person the firm
 * means, so its password, two-step, linked sign-ins and open sessions go. The person gets in through the firm's SSO or a
 * reset link sent to their inbox. A confirmed account is left as it is. `using` is the SSO sign-in going on now.
 */
export async function clearUnconfirmed(db: Db, userId: string, using: { provider: string; subject: string } | null = null): Promise<void> {
  const open = await db.query("SELECT 1 FROM users WHERE id = $1 AND email_confirmed_at IS NULL FOR UPDATE", [userId]);
  if (!open.rows.length) return;
  await db.query("UPDATE users SET password_hash = $2, totp_secret = NULL, totp_enabled_at = NULL, totp_last_step = NULL, backup_codes = '{}' WHERE id = $1", [userId, await unusablePassword()]);
  await db.query("DELETE FROM user_identities WHERE user_id = $1 AND (provider, subject) IS DISTINCT FROM ($2::text, $3::text)", [userId, using?.provider ?? null, using?.subject ?? null]);
  await db.query("DELETE FROM mfa_challenges WHERE user_id = $1", [userId]);
  await db.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
  await db.query("DELETE FROM addin_tokens WHERE user_id = $1", [userId]);
}

// ---------------------------------------------------------------------------
// Forgot password
// ---------------------------------------------------------------------------

/** Email a reset link if the account exists. Says nothing either way. */
export async function requestReset(email: string, base: string): Promise<void> {
  const rows = await query<{ id: string; name: string }>("SELECT id, name FROM users WHERE email = $1", [email]);
  const user = rows[0];
  if (!user) return;
  const token = newToken();
  await query("DELETE FROM password_resets WHERE user_id = $1 OR expires_at < now()", [user.id]);
  await query("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES ($1, $2, $3)", [hashToken(token), user.id, new Date(Date.now() + RESET_HOURS * HOUR_MS)]);
  const link = `${base}/reset/${token}`;
  const sent = await sendEmail({
    to: email,
    subject: "Reset your Whitlock password",
    text: `Hi ${user.name},\n\nUse this link to set a new password: ${link}\n\nIt works once and expires in ${RESET_HOURS} hour. If you did not ask for this, ignore this email.`,
    html: `<p>Hi ${escapeHtml(user.name)},</p><p><a href="${link}">Set a new password</a></p><p>The link works once and expires in ${RESET_HOURS} hour. If you did not ask for this, ignore this email.</p>`,
  });
  if (!sent && process.env.NODE_ENV !== "production") console.log(`Password reset link (email is off): ${link}`);
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const p = checkPassword(password);
  const rows = await query<{ user_id: string }>("DELETE FROM password_resets WHERE token_hash = $1 AND expires_at > now() RETURNING user_id", [hashToken(token)]);
  const userId = rows[0]?.user_id;
  if (!userId) throw new HttpError(BAD_REQUEST, "This reset link has expired or was already used. Ask for a new one.");
  // The link came by email, so this person reads that inbox.
  await query("UPDATE users SET password_hash = $2, email_confirmed_at = COALESCE(email_confirmed_at, now()) WHERE id = $1", [userId, await hashPassword(p)]);
  await endAllSessions(userId);
  const orgs = await query<{ org_id: string }>("SELECT org_id FROM memberships WHERE user_id = $1", [userId]);
  await Promise.all(orgs.map((o) => withOrg(o.org_id, (db) => audit(db, o.org_id, userId, "user.password_reset"))));
}

/** Change a password while signed in. Other sessions end. */
export async function changePassword(userId: string, sessionHash: string, current: string, next: string, verify: (p: string, h: string) => Promise<boolean>): Promise<void> {
  const p = checkPassword(next);
  const rows = await query<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [userId]);
  if (!rows[0] || !(await verify(current, rows[0].password_hash))) throw new HttpError(BAD_REQUEST, "Current password is wrong.");
  await query("UPDATE users SET password_hash = $2 WHERE id = $1", [userId, await hashPassword(p)]);
  await endAllSessions(userId, undefined, sessionHash);
}

// ---------------------------------------------------------------------------
// Email invites to join a firm
// ---------------------------------------------------------------------------

export type InviteInfo = { orgId: string; firmName: string; email: string; name: string; role: string; hasAccount: boolean };

export async function createMemberInvite(
  orgId: string,
  firmName: string,
  inviter: { id: string; name: string },
  input: { email: string; name: string; role: "admin" | "member" },
  base: string,
): Promise<{ id: string; link: string; emailed: boolean }> {
  const member = await query("SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = $1 AND u.email = $2", [orgId, input.email]);
  if (member.length) throw new HttpError(CONFLICT, "This person is already a member.");
  const token = newToken();
  const { rows } = await withTx(async (db) => {
    const full = await trialFull(db, orgId, input.email);
    // Sending an open invite again adds nobody.
    const open = full && (await db.query("SELECT 1 FROM member_invites WHERE org_id = $1 AND email = $2 AND expires_at > now()", [orgId, input.email])).rows.length > 0;
    if (full && !open) throw new HttpError(PAYMENT_REQUIRED, TRIAL_FULL);
    return db.query<{ id: string }>(
      `INSERT INTO member_invites (token_hash, org_id, email, name, role, invited_by, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (org_id, email) DO UPDATE SET token_hash = EXCLUDED.token_hash, name = EXCLUDED.name, role = EXCLUDED.role,
         invited_by = EXCLUDED.invited_by, expires_at = EXCLUDED.expires_at, emailed = false
       RETURNING id`,
      [hashToken(token), orgId, input.email, input.name, input.role, inviter.id, new Date(Date.now() + INVITE_DAYS * DAY_MS)],
    );
  });
  const link = `${base}/join/${token}`;
  const emailed = await sendEmail({
    to: input.email,
    subject: `Join ${firmName} on Whitlock`,
    text: `${inviter.name} invited you to ${firmName} on Whitlock.\n\nJoin here: ${link}\n\nThe link works once and expires in ${INVITE_DAYS} days.`,
    html: `<p>${escapeHtml(inviter.name)} invited you to <b>${escapeHtml(firmName)}</b> on Whitlock.</p><p><a href="${link}">Join ${escapeHtml(firmName)}</a></p><p>The link works once and expires in ${INVITE_DAYS} days.</p>`,
  });
  if (emailed) await query("UPDATE member_invites SET emailed = true WHERE token_hash = $1", [hashToken(token)]);
  await withOrg(orgId, (db) => audit(db, orgId, inviter.id, "member.invited", input.email, { role: input.role }));
  return { id: rows[0].id, link, emailed };
}

export async function peekMemberInvite(token: string): Promise<InviteInfo | null> {
  const rows = await query<{ org_id: string; firm: string; email: string; name: string; role: string; has_account: boolean }>(
    `SELECT i.org_id, o.name AS firm, i.email, i.name, i.role, EXISTS (SELECT 1 FROM users u WHERE u.email = i.email) AS has_account
       FROM member_invites i JOIN organizations o ON o.id = i.org_id
      WHERE i.token_hash = $1 AND i.expires_at > now()`,
    [hashToken(token)],
  );
  const r = rows[0];
  return r ? { orgId: r.org_id, firmName: r.firm, email: r.email, name: r.name, role: r.role, hasAccount: r.has_account } : null;
}

/**
 * Use an invite. A new person sets their name and password here. Someone who already has
 * an account must be signed in as the invited email. Returns the user and firm to sign in to.
 */
export async function acceptMemberInvite(
  token: string,
  signedIn: { id: string; email: string } | null,
  input: { name?: unknown; password?: unknown },
): Promise<{ userId: string; orgId: string }> {
  const result = await withTx(async (db) => {
    // Checked before the invite is taken, in the same order as sending one, so the two never wait on each other.
    const firm = (await db.query<{ org_id: string; email: string }>("SELECT org_id, email FROM member_invites WHERE token_hash = $1", [hashToken(token)])).rows[0];
    const full = Boolean(firm) && (await trialFull(db, firm.org_id, firm.email, false));
    const inv = await db.query<{ id: string; org_id: string; email: string; role: string; name: string; emailed: boolean }>(
      "DELETE FROM member_invites WHERE token_hash = $1 AND expires_at > now() RETURNING id, org_id, email, role, name, emailed",
      [hashToken(token)],
    );
    const invite = inv.rows[0];
    if (!invite) throw new HttpError(BAD_REQUEST, "This invite has expired or was already used. Ask your firm for a new one.");
    const existing = await db.query<{ id: string }>("SELECT id FROM users WHERE email = $1", [invite.email]);
    const owned = existing.rows[0];
    if (owned && signedIn?.id !== owned.id) throw new HttpError(UNAUTHORIZED, `Sign in as ${invite.email} to accept this invite.`);
    const name = typeof input.name === "string" && input.name.trim() ? input.name.trim().slice(0, NAME_MAX) : invite.name;
    const userId = owned
      ? owned.id
      : (
          await db.query<{ id: string }>("INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id", [
            invite.email,
            name || invite.email,
            await hashPassword(checkPassword(input.password)),
          ])
        ).rows[0].id;
    if (invite.emailed) await db.query("UPDATE users SET email_confirmed_at = COALESCE(email_confirmed_at, now()) WHERE id = $1", [userId]);
    const added = await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING 1", [invite.org_id, userId, invite.role]);
    // Nothing above is kept, so the invite still works once the firm has a plan.
    if (full && added.rows.length) throw new HttpError(PAYMENT_REQUIRED, TRIAL_FULL_JOINING);
    return { userId, orgId: invite.org_id, email: invite.email };
  });
  await withOrg(result.orgId, (db) => audit(db, result.orgId, result.userId, "member.joined", result.email));
  await queueSeatSync(result.orgId);
  return { userId: result.userId, orgId: result.orgId };
}

export async function listInvites(orgId: string) {
  return query<{ id: string; email: string; name: string; role: string; expires_at: Date; created_at: Date }>(
    "SELECT id, email, name, role, expires_at, created_at FROM member_invites WHERE org_id = $1 ORDER BY created_at DESC",
    [orgId],
  );
}

export async function cancelInvite(orgId: string, userId: string, inviteId: string): Promise<void> {
  const rows = await query<{ email: string }>("DELETE FROM member_invites WHERE id = $1 AND org_id = $2 RETURNING email", [inviteId, orgId]);
  if (!rows[0]) throw notFound("Invite");
  await withOrg(orgId, (db) => audit(db, orgId, userId, "member.invite_cancelled", rows[0].email));
}

// ---------------------------------------------------------------------------
// Two-step sign-in
// ---------------------------------------------------------------------------

type TotpRow = { totp_secret: string | null; totp_enabled_at: Date | null; totp_last_step: string | null; backup_codes: string[] };

async function totpRow(userId: string): Promise<TotpRow> {
  const rows = await query<TotpRow>("SELECT totp_secret, totp_enabled_at, totp_last_step, backup_codes FROM users WHERE id = $1", [userId]);
  return rows[0];
}

export async function twoStepStatus(userId: string): Promise<{ enabled: boolean; backupLeft: number; available: boolean }> {
  const r = await totpRow(userId);
  return { enabled: Boolean(r?.totp_enabled_at), backupLeft: r?.backup_codes.length ?? 0, available: secretsReady() };
}

/** Make a new secret (not on until confirmed). Returns it and a QR code to scan. */
export async function startTwoStep(userId: string, email: string): Promise<{ secret: string; qr: string; url: string }> {
  if (!secretsReady()) throw new HttpError(BAD_REQUEST, "Two-step sign-in is not set up on this server (CONNECTOR_KEY is missing).");
  const r = await totpRow(userId);
  if (r.totp_enabled_at) throw new HttpError(CONFLICT, "Two-step sign-in is already on.");
  const secret = newSecret();
  await query("UPDATE users SET totp_secret = $2 WHERE id = $1", [userId, seal(secret)]);
  const url = otpauthUrl(secret, email);
  return { secret, url, qr: await QRCode.toDataURL(url, { margin: 1, width: QR_WIDTH }) };
}

/** Check a code against the person's secret, so it cannot be used twice. */
async function useCode(userId: string, code: string, r: TotpRow): Promise<boolean> {
  if (!r.totp_secret) return false;
  const step = verifyCode(open<string>(r.totp_secret), code, r.totp_last_step === null ? null : Number(r.totp_last_step));
  if (step === null) return false;
  const upd = await query("UPDATE users SET totp_last_step = $2 WHERE id = $1 AND (totp_last_step IS NULL OR totp_last_step < $2) RETURNING 1", [userId, step]);
  return upd.length > 0;
}

async function useBackupCode(userId: string, code: string): Promise<boolean> {
  const rows = await query("UPDATE users SET backup_codes = array_remove(backup_codes, $2) WHERE id = $1 AND $2 = ANY(backup_codes) RETURNING 1", [userId, hashBackupCode(code)]);
  return rows.length > 0;
}

/** Turn two-step on after the first good code. Returns the backup codes, shown once. */
export async function confirmTwoStep(userId: string, sessionHash: string, code: string): Promise<string[]> {
  const r = await totpRow(userId);
  if (r.totp_enabled_at) throw new HttpError(CONFLICT, "Two-step sign-in is already on.");
  if (!(await useCode(userId, code, r))) throw new HttpError(BAD_REQUEST, "That code is not right. Check the time on your phone and try again.");
  const codes = newBackupCodes();
  await query("UPDATE users SET totp_enabled_at = now(), backup_codes = $2 WHERE id = $1", [userId, codes.map(hashBackupCode)]);
  await query("UPDATE sessions SET mfa_ok = true WHERE token_hash = $1", [sessionHash]);
  await auditAllFirms(userId, "user.two_step_on");
  return codes;
}

/** Codes typed in Account count apart from sign-in, so tries at the door can't lock a signed-in person out of their settings. */
const accountCodeKey = (userId: string) => `account-code:${userId}`;

export async function newBackupCodesFor(userId: string, code: string): Promise<string[]> {
  const key = accountCodeKey(userId);
  await takeTry(key);
  const r = await totpRow(userId);
  if (!r.totp_enabled_at || !(await useCode(userId, code, r))) throw new HttpError(BAD_REQUEST, "That code is not right.");
  await clearFailures([key]);
  const codes = newBackupCodes();
  await query("UPDATE users SET backup_codes = $2 WHERE id = $1", [userId, codes.map(hashBackupCode)]);
  return codes;
}

/** Turn two-step off. Refused while any of the person's firms requires it. */
export async function disableTwoStep(userId: string, code: string): Promise<void> {
  const required = await query("SELECT 1 FROM memberships m JOIN organizations o ON o.id = m.org_id WHERE m.user_id = $1 AND o.require_mfa", [userId]);
  if (required.length) throw new HttpError(BAD_REQUEST, "Your firm requires two-step sign-in, so it cannot be turned off.");
  await checkCode(userId, code, accountCodeKey(userId));
  await query("UPDATE users SET totp_secret = NULL, totp_enabled_at = NULL, totp_last_step = NULL, backup_codes = '{}' WHERE id = $1", [userId]);
  await auditAllFirms(userId, "user.two_step_off");
}

async function auditAllFirms(userId: string, action: string): Promise<void> {
  const orgs = await query<{ org_id: string }>("SELECT org_id FROM memberships WHERE user_id = $1", [userId]);
  await Promise.all(orgs.map((o) => withOrg(o.org_id, (db) => audit(db, o.org_id, userId, action))));
}

export async function needsCode(userId: string): Promise<boolean> {
  return Boolean((await totpRow(userId))?.totp_enabled_at);
}

/** After a right password: a short-lived challenge that waits for the code. */
export async function startChallenge(userId: string, orgId: string | null): Promise<string> {
  const token = newToken();
  await query("DELETE FROM mfa_challenges WHERE expires_at < now()");
  await query("INSERT INTO mfa_challenges (token_hash, user_id, org_id, expires_at) VALUES ($1, $2, $3, $4)", [
    hashToken(token),
    userId,
    orgId,
    new Date(Date.now() + CHALLENGE_MINUTES * MINUTE_MS),
  ]);
  return token;
}

/** Check a code or a backup code. Wrong ones count for the person, however many times they start signing in again. */
async function checkCode(userId: string, code: string, key = `code:${userId}`): Promise<void> {
  await takeTry(key);
  const r = await totpRow(userId);
  const ok = (await useCode(userId, code, r)) || (await useBackupCode(userId, code));
  if (!ok) throw new HttpError(BAD_REQUEST, "That code is not right.");
  await clearFailures([key]);
}

/** A session from before two-step was turned on passes the code now, so it doesn't have to sign in again. */
export async function passTwoStep(userId: string, sessionHash: string, code: string): Promise<void> {
  if (!(await needsCode(userId))) throw new HttpError(BAD_REQUEST, "Set up two-step sign-in first.");
  await checkCode(userId, code);
  await query("UPDATE sessions SET mfa_ok = true WHERE token_hash = $1", [sessionHash]);
}

/** Check the code for a challenge. Returns who to sign in. */
export async function finishChallenge(token: string, code: string): Promise<{ userId: string; orgId: string | null }> {
  const rows = await query<{ user_id: string; org_id: string | null; attempts: number }>(
    "UPDATE mfa_challenges SET attempts = attempts + 1 WHERE token_hash = $1 AND expires_at > now() RETURNING user_id, org_id, attempts",
    [hashToken(token)],
  );
  const c = rows[0];
  if (!c) throw new HttpError(UNAUTHORIZED, "This sign-in timed out. Enter your password again.");
  if (c.attempts > MAX_CODE_TRIES) {
    await query("DELETE FROM mfa_challenges WHERE token_hash = $1", [hashToken(token)]);
    throw new HttpError(TOO_MANY, "Too many wrong codes. Enter your password again.");
  }
  await checkCode(c.user_id, code);
  await query("DELETE FROM mfa_challenges WHERE token_hash = $1", [hashToken(token)]);
  return { userId: c.user_id, orgId: c.org_id };
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export type SessionInfo = { id: string; kind: "web" | "word"; device: string; ip: string; created_at: Date; last_seen_at: Date | null; current: boolean };

/** Every place the person is signed in. Ids are short hashes, never the token. */
export async function listSessions(userId: string, currentHash: string): Promise<SessionInfo[]> {
  const web = await query<{ token_hash: string; user_agent: string; ip: string; created_at: Date; last_seen_at: Date }>(
    "SELECT token_hash, user_agent, ip, created_at, last_seen_at FROM sessions WHERE user_id = $1 AND expires_at > now() ORDER BY last_seen_at DESC",
    [userId],
  );
  const word = await query<{ token_hash: string; user_agent: string; created_at: Date; last_used_at: Date | null }>(
    "SELECT token_hash, user_agent, created_at, last_used_at FROM addin_tokens WHERE user_id = $1 AND expires_at > now() ORDER BY created_at DESC",
    [userId],
  );
  return [
    ...web.map((s) => ({ id: `w:${shortId(s.token_hash)}`, kind: "web" as const, device: device(s.user_agent), ip: s.ip, created_at: s.created_at, last_seen_at: s.last_seen_at, current: s.token_hash === currentHash })),
    ...word.map((s) => ({ id: `a:${shortId(s.token_hash)}`, kind: "word" as const, device: `Word · ${device(s.user_agent)}`, ip: "", created_at: s.created_at, last_seen_at: s.last_used_at, current: false })),
  ];
}

const SHORT_ID = 16;
const shortId = (hash: string) => crypto.createHash("sha256").update(hash).digest("hex").slice(0, SHORT_ID);

/** End one session by its short id. */
export async function endSessionById(userId: string, id: string): Promise<void> {
  const [kind, short] = id.split(":");
  const table = kind === "a" ? "addin_tokens" : "sessions";
  const rows = await query<{ token_hash: string }>(`SELECT token_hash FROM ${table} WHERE user_id = $1`, [userId]);
  const hit = rows.find((r) => shortId(r.token_hash) === short);
  if (!hit) throw notFound("Session");
  await query(`DELETE FROM ${table} WHERE token_hash = $1`, [hit.token_hash]);
}

const BROWSERS: [string, string][] = [
  ["Edg/", "Edge"],
  ["Chrome/", "Chrome"],
  ["Firefox/", "Firefox"],
  ["Safari/", "Safari"],
];
const SYSTEMS: [string, string][] = [
  ["Windows", "Windows"],
  ["Mac OS", "Mac"],
  ["iPhone", "iPhone"],
  ["Android", "Android"],
  ["Linux", "Linux"],
];

/** "Chrome on Mac" from a user agent. */
export function device(ua: string): string {
  const browser = BROWSERS.find(([k]) => ua.includes(k))?.[1] ?? "Browser";
  const system = SYSTEMS.find(([k]) => ua.includes(k))?.[1];
  return system ? `${browser} on ${system}` : browser;
}
