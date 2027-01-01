import "server-only";
import crypto from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isUuid, query } from "./db";

export const SESSION_COOKIE = "wl_session";
const SESSION_DAYS = 30;
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;

import type { Role } from "./roles";
export { isAdmin, type Role } from "./roles";

export type SessionUser = { id: string; email: string; name: string };

export type OrgContext = {
  user: SessionUser;
  org: { id: string; name: string };
  role: Role;
  sessionHash: string;
  /** The firm requires two-step sign-in and this session has not passed it yet. */
  mfaSetupNeeded: boolean;
  /** This session passed a two-step code (or SSO). */
  mfaOk: boolean;
  /** This session started through single sign-on. */
  sso: boolean;
};

export { hashPassword, hashToken, normalizeEmail, verifyPassword } from "./passwords";
import { hashToken } from "./passwords";
import { clientIp } from "./ratelimit";
import { UNATTENDED_HEADER } from "./sign-in-path";

const USER_AGENT_MAX = 300;
/** Update a session's "last used" time at most this often. */
const SEEN_EVERY_MS = 60_000;

export async function startSession(userId: string, orgId: string | null, opts: { mfaOk?: boolean; sso?: boolean } = {}): Promise<void> {
  const token = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const h = await headers();
  await query(
    "INSERT INTO sessions (token_hash, user_id, active_org, expires_at, user_agent, ip, mfa_ok, sso) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
    [hashToken(token), userId, orgId, expires, (h.get("user-agent") ?? "").slice(0, USER_AGENT_MAX), clientIp(h), Boolean(opts.mfaOk || opts.sso), Boolean(opts.sso)],
  );
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
  jar.delete(SESSION_COOKIE);
}

type SessionRow = {
  token_hash: string;
  created_at: Date;
  last_seen_at: Date;
  mfa_ok: boolean;
  sso: boolean;
  active_org: string | null;
  user_id: string;
  email: string;
  name: string;
};

async function readSession(): Promise<SessionRow | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await query<SessionRow>(
    `SELECT s.token_hash, s.active_org, s.created_at, s.last_seen_at, s.mfa_ok, s.sso, u.id AS user_id, u.email, u.name
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

/**
 * Returns the signed-in user and their active firm, or null.
 * Membership is checked on every call, so removing a member takes effect at once.
 */
export const getOrgContext = cache(async (): Promise<OrgContext | null> => {
  const s = await readSession();
  if (!s) return null;
  const user = { id: s.user_id, email: s.email, name: s.name };

  // Use the session's active firm if the user still belongs to it; otherwise their first firm.
  const memberships = await query<{
    org_id: string;
    name: string;
    role: Role;
    require_mfa: boolean;
    session_hours: number;
    idle_minutes: number | null;
    require_sso: boolean;
    break_glass_user: string | null;
  }>(
    `SELECT m.org_id, o.name, m.role, o.require_mfa, o.session_hours, o.idle_minutes, o.require_sso, o.break_glass_user
       FROM memberships m JOIN organizations o ON o.id = m.org_id
      WHERE m.user_id = $1
      ORDER BY m.created_at`,
    [user.id],
  );
  if (memberships.length === 0) return null;
  let active = memberships.find((m) => m.org_id === s.active_org);
  if (!active) {
    active = memberships[0];
    await query("UPDATE sessions SET active_org = $1 WHERE token_hash = $2", [active.org_id, s.token_hash]);
  }
  // The firm's sign-in rules: how long a session lasts, and how long it may sit unused.
  const now = Date.now();
  const tooOld = new Date(s.created_at).getTime() + active.session_hours * HOUR_MS < now;
  const idle = active.idle_minutes !== null && new Date(s.last_seen_at).getTime() + active.idle_minutes * MINUTE_MS < now;
  // A firm that requires SSO refuses password sessions, except its one break-glass owner.
  const needsSso = active.require_sso && !s.sso && active.break_glass_user !== user.id;
  if (tooOld || idle || needsSso) {
    await query("DELETE FROM sessions WHERE token_hash = $1", [s.token_hash]);
    return null;
  }
  // A page left open keeps asking for news on its own. Only a person using it counts as activity.
  const unattended = (await headers()).get(UNATTENDED_HEADER) === "1";
  if (!unattended && now - new Date(s.last_seen_at).getTime() > SEEN_EVERY_MS) {
    await query("UPDATE sessions SET last_seen_at = now() WHERE token_hash = $1", [s.token_hash]);
  }
  return {
    user,
    org: { id: active.org_id, name: active.name },
    role: active.role,
    sessionHash: s.token_hash,
    mfaSetupNeeded: active.require_mfa && !s.mfa_ok,
    mfaOk: s.mfa_ok,
    sso: s.sso,
  };
});

/** The signed-in person, also when they belong to no firm right now (removed from their last one). */
export async function getSignedIn(): Promise<{ user: SessionUser; sessionHash: string } | null> {
  const ctx = await getOrgContext();
  if (ctx) return { user: ctx.user, sessionHash: ctx.sessionHash };
  // getOrgContext deletes a session that is too old or breaks the firm's rules, so one still here has no firm.
  const s = await readSession();
  return s ? { user: { id: s.user_id, email: s.email, name: s.name }, sessionHash: s.token_hash } : null;
}

/** For pages: redirect to /login when signed out, and to /no-firm when the person belongs to no firm. */
export async function requireOrgPage(): Promise<OrgContext> {
  const ctx = await getOrgContext();
  if (!ctx) redirect((await getSignedIn()) ? "/no-firm" : "/login");
  if (ctx.mfaSetupNeeded) redirect("/setup-two-step");
  return ctx;
}

export async function listUserOrgs(userId: string) {
  return query<{ org_id: string; name: string; role: Role }>(
    `SELECT m.org_id, o.name, m.role
       FROM memberships m JOIN organizations o ON o.id = m.org_id
      WHERE m.user_id = $1 ORDER BY o.name`,
    [userId],
  );
}

export async function switchOrg(ctx: OrgContext, orgId: string): Promise<boolean> {
  if (!isUuid(orgId)) return false;
  const rows = await query("SELECT 1 FROM memberships WHERE user_id = $1 AND org_id = $2", [ctx.user.id, orgId]);
  if (rows.length === 0) return false;
  await query("UPDATE sessions SET active_org = $1 WHERE token_hash = $2", [orgId, ctx.sessionHash]);
  return true;
}
