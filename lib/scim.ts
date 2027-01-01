import "server-only";
import { forgetInbox } from "./inbox-triage";
import { forgetConnections } from "./connectors";
import { forgetNango } from "./nango";
import { queueSeatSync, TRIAL_FULL, trialFull } from "./billing";
import { query, withOrg, withTx, isUuid } from "./db";
import { audit } from "./audit";
import { BAD_TEXT, HttpError, isBadTextError } from "./errors";
import { hashToken, normalizeEmail } from "./passwords";
import { clearUnconfirmed, endAllSessions, unusablePassword } from "./accounts";
import { domainOwner } from "./sso";

// SCIM 2.0 (RFC 7643/7644): an identity provider such as Okta or Entra ID adds, changes
// and removes a firm's members. Each firm has its own bearer token, stored hashed.

const OK = 200;
const SERVER_ERROR = 500;
const BAD_REQUEST = 400;
const UNAUTHORIZED = 401;
const NOT_FOUND = 404;
const PAYMENT_REQUIRED = 402;
const CONFLICT = 409;
const NAME_MAX = 120;
const DEFAULT_COUNT = 100;
const MAX_COUNT = 200;

export const USER_SCHEMA = "urn:ietf:params:scim:schemas:core:2.0:User";
export const LIST_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:ListResponse";
const ERROR_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:Error";
const PATCH_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:PatchOp";

export class ScimError extends HttpError {}

/** A SCIM reply with the right content type. */
export function scimJson(data: unknown, status = OK): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/scim+json" } });
}

export function scimErrorResponse(caught: unknown): Response {
  const err = isBadTextError(caught) ? new ScimError(BAD_REQUEST, BAD_TEXT) : caught;
  const status = err instanceof HttpError ? err.status : SERVER_ERROR;
  const detail = err instanceof HttpError ? err.message : "Server error";
  if (!(err instanceof HttpError)) console.error("SCIM error", err);
  return scimJson({ schemas: [ERROR_SCHEMA], status: String(status), detail }, status);
}

/** The JSON body of a SCIM request. */
export async function scimBody(req: Request): Promise<Record<string, unknown>> {
  const body: unknown = await req.json().catch(() => null);
  if (body === null || typeof body !== "object" || Array.isArray(body)) throw new ScimError(BAD_REQUEST, "The request body must be a JSON object.");
  return body as Record<string, unknown>;
}

/** The firm a SCIM bearer token belongs to. */
export async function scimOrg(req: Request): Promise<string> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  if (!token) throw new ScimError(UNAUTHORIZED, "Missing bearer token.");
  const rows = await query<{ id: string }>("SELECT id FROM organizations WHERE scim_token_hash = $1", [hashToken(token)]);
  if (!rows[0]) throw new ScimError(UNAUTHORIZED, "Invalid token.");
  return rows[0].id;
}

type MemberRow = { id: string; email: string; name: string; role: string; created_at: Date };

function toScim(m: MemberRow, base: string) {
  const [given, ...rest] = m.name.split(" ");
  return {
    schemas: [USER_SCHEMA],
    id: m.id,
    userName: m.email,
    displayName: m.name,
    name: { formatted: m.name, givenName: given ?? "", familyName: rest.join(" ") },
    emails: [{ value: m.email, primary: true, type: "work" }],
    active: true,
    meta: { resourceType: "User", created: new Date(m.created_at).toISOString(), location: `${base}/Users/${m.id}` },
  };
}

const MEMBER_SQL = `SELECT u.id, u.email, u.name, m.role, m.created_at FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = $1`;

async function member(orgId: string, userId: string): Promise<MemberRow> {
  if (!isUuid(userId)) throw new ScimError(NOT_FOUND, "User not found.");
  const rows = await query<MemberRow>(`${MEMBER_SQL} AND u.id = $2`, [orgId, userId]);
  if (!rows[0]) throw new ScimError(NOT_FOUND, "User not found.");
  return rows[0];
}

// The one filter identity providers send: userName eq "a@b.com". Matches 'userName eq "a@b.com"'; rejects 'name co "a"'.
// https://regex101.com/?regex=%5EuserName%5Cs%2Beq%5Cs%2B%22(%5B%5E%22%5D%2B)%22%24&testString=userName%20eq%20%22a%40b.com%22
const USERNAME_FILTER = /^userName\s+eq\s+"([^"]+)"$/i;

export async function listUsers(orgId: string, url: URL, base: string) {
  const filter = url.searchParams.get("filter") ?? "";
  const match = USERNAME_FILTER.exec(filter.trim());
  if (filter && !match) throw new ScimError(BAD_REQUEST, "Only the filter userName eq \"...\" is supported.");
  const start = Math.max(1, Number(url.searchParams.get("startIndex")) || 1);
  const count = Math.min(MAX_COUNT, Math.max(0, Number(url.searchParams.get("count") ?? DEFAULT_COUNT) || 0));
  const rows = match ? await query<MemberRow>(`${MEMBER_SQL} AND u.email = $2`, [orgId, normalizeEmail(match[1])]) : await query<MemberRow>(`${MEMBER_SQL} ORDER BY m.created_at`, [orgId]);
  const page = rows.slice(start - 1, start - 1 + count);
  return { schemas: [LIST_SCHEMA], totalResults: rows.length, startIndex: start, itemsPerPage: page.length, Resources: page.map((m) => toScim(m, base)) };
}

export async function getUser(orgId: string, userId: string, base: string) {
  return toScim(await member(orgId, userId), base);
}

type ScimUserInput = {
  userName?: unknown;
  displayName?: unknown;
  name?: { formatted?: unknown; givenName?: unknown; familyName?: unknown };
  emails?: { value?: unknown; primary?: unknown }[];
  active?: unknown;
};

function nameFrom(body: ScimUserInput, fallback: string): string {
  const parts = [body.name?.givenName, body.name?.familyName].filter((p): p is string => typeof p === "string" && p.length > 0).join(" ");
  const picked = [body.displayName, body.name?.formatted, parts].find((v): v is string => typeof v === "string" && v.trim().length > 0);
  return (picked ?? fallback).trim().slice(0, NAME_MAX);
}

function emailFrom(body: ScimUserInput): string {
  const emails = Array.isArray(body.emails) ? body.emails : [];
  const primary = emails.find((e) => e?.primary === true)?.value ?? emails[0]?.value;
  const raw = typeof body.userName === "string" && body.userName.includes("@") ? body.userName : primary;
  if (typeof raw !== "string" || !raw.includes("@")) throw new ScimError(BAD_REQUEST, "userName must be an email address.");
  return normalizeEmail(raw);
}

/** Add a member. An existing Whitlock account is added to the firm; otherwise one is made. */
export async function createUser(orgId: string, body: ScimUserInput, base: string) {
  const email = emailFrom(body);
  const name = nameFrom(body, email);
  if (isFalse(body.active)) throw new ScimError(BAD_REQUEST, "Cannot create an inactive user.");
  const userId = await withTx(async (db) => {
    const full = await trialFull(db, orgId, email);
    const existing = await db.query<{ id: string }>("SELECT id FROM users WHERE email = $1", [email]);
    const id =
      existing.rows[0]?.id ??
      (
        await db.query<{ id: string }>("INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id", [
          email,
          name,
          await unusablePassword(),
        ])
      ).rows[0].id;
    const added = await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING RETURNING 1", [orgId, id]);
    if (!added.rows.length) throw new ScimError(CONFLICT, "This user is already a member.");
    if (full) throw new ScimError(PAYMENT_REQUIRED, TRIAL_FULL);
    await clearUnconfirmed(db, id);
    return id;
  });
  await withOrg(orgId, (db) => audit(db, orgId, null, "member.scim_added", email));
  await queueSeatSync(orgId);
  return toScim(await member(orgId, userId), base);
}

/** Remove a member: the membership goes and every session and Word token for this firm ends. */
export async function removeUser(orgId: string, userId: string): Promise<void> {
  const m = await member(orgId, userId);
  if (m.role === "owner") throw new ScimError(BAD_REQUEST, "Owners cannot be removed through SCIM. Change their role in Whitlock first.");
  await query("DELETE FROM memberships WHERE org_id = $1 AND user_id = $2", [orgId, userId]);
  await endAllSessions(userId, orgId);
  await forgetNango(orgId, userId);
  await forgetConnections(orgId, userId);
  await forgetInbox(orgId, userId);
  await withOrg(orgId, (db) => audit(db, orgId, null, "member.scim_removed", m.email));
  await queueSeatSync(orgId);
}

async function rename(orgId: string, userId: string, name: string): Promise<void> {
  if (!name) return;
  await query("UPDATE users SET name = $2 WHERE id = $1", [userId, name]);
  await withOrg(orgId, (db) => audit(db, orgId, null, "member.scim_updated", name));
}

/**
 * Change a person's sign-in email. The account belongs to the person, and may be used at other firms too, so a firm can
 * change it only on a domain it has verified, and only for someone who is in no other firm.
 */
async function changeEmail(orgId: string, m: MemberRow, email: string): Promise<void> {
  if (email === m.email) return;
  const refuse = (why: string) => new ScimError(BAD_REQUEST, `${m.email} can't be changed to ${email}: ${why}`);
  if ((await domainOwner(email.split("@")[1] ?? ""))?.org_id !== orgId) throw refuse("the new address must be on a domain your firm has verified in Whitlock.");
  if (m.role === "owner") throw refuse("an owner's address can't be changed through SCIM.");
  if ((await query("SELECT 1 FROM memberships WHERE user_id = $1 AND org_id <> $2", [m.id, orgId])).length) throw refuse("this person also belongs to another firm.");
  const rows = await query("UPDATE users SET email = $2 WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM users u WHERE u.email = $2) RETURNING 1", [m.id, email]);
  if (!rows.length) throw new ScimError(CONFLICT, `${email} already has a Whitlock account.`);
  // A reset link waiting in the old inbox must not open the account any more.
  await query("DELETE FROM password_resets WHERE user_id = $1", [m.id]);
  await withOrg(orgId, (db) => audit(db, orgId, null, "member.scim_updated", `${m.email} is now ${email}`));
}

const isFalse = (v: unknown) => v === false || (typeof v === "string" && v.toLowerCase() === "false");

/** Replace a user. active=false removes them from the firm. */
export async function replaceUser(orgId: string, userId: string, body: ScimUserInput, base: string) {
  const m = await member(orgId, userId);
  if (isFalse(body.active)) {
    await removeUser(orgId, userId);
    return { ...toScim(m, base), active: false };
  }
  if (body.userName !== undefined) await changeEmail(orgId, m, emailFrom(body));
  await rename(orgId, userId, nameFrom(body, ""));
  return toScim(await member(orgId, userId), base);
}

/** The name after a PATCH: the whole name when it is sent, or the part that changed next to the part that did not. */
function patchedName(merged: Record<string, unknown>, now: string): string {
  const inner = (merged.name ?? {}) as Record<string, unknown>;
  const part = (key: string) => merged[`name.${key}`] ?? inner[key];
  const [given, ...family] = now.split(" ");
  const changed = part("givenName") !== undefined || part("familyName") !== undefined;
  const name = changed ? { givenName: part("givenName") ?? given, familyName: part("familyName") ?? family.join(" ") } : {};
  return nameFrom({ displayName: merged.displayName, name: { formatted: part("formatted"), ...name } }, "");
}

type PatchOp = { op?: unknown; path?: unknown; value?: unknown };

/** Okta sends {op:"replace", value:{active:false}}; Entra sends {op:"Replace", path:"active", value:"False"}. */
export async function patchUser(orgId: string, userId: string, body: { schemas?: unknown; Operations?: PatchOp[] }, base: string) {
  if (!Array.isArray(body.Operations)) throw new ScimError(BAD_REQUEST, `Send a ${PATCH_SCHEMA} body with Operations.`);
  const m = await member(orgId, userId);
  const changes = body.Operations.filter((o) => typeof o?.op === "string" && ["replace", "add"].includes(o.op.toLowerCase()));
  const values = changes.map((o) => (typeof o.path === "string" ? { [o.path]: o.value } : ((o.value ?? {}) as Record<string, unknown>)));
  const merged = Object.assign({}, ...values) as Record<string, unknown>;
  if (isFalse(merged.active)) {
    await removeUser(orgId, userId);
    return { ...toScim(m, base), active: false };
  }
  if (merged.userName !== undefined) await changeEmail(orgId, m, emailFrom({ userName: merged.userName }));
  await rename(orgId, userId, patchedName(merged, m.name));
  return toScim(await member(orgId, userId), base);
}

export function serviceProviderConfig() {
  return {
    schemas: ["urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig"],
    patch: { supported: true },
    bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
    filter: { supported: true, maxResults: MAX_COUNT },
    changePassword: { supported: false },
    sort: { supported: false },
    etag: { supported: false },
    authenticationSchemes: [{ type: "oauthbearertoken", name: "Bearer token", description: "The SCIM token from Whitlock Settings.", primary: true }],
  };
}
