import "server-only";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isUuid, query } from "./db";

export const SESSION_COOKIE = "wl_session";
const SESSION_DAYS = 30;

export type Role = "owner" | "admin" | "member";

export type SessionUser = { id: string; email: string; name: string };

export type OrgContext = {
  user: SessionUser;
  org: { id: string; name: string };
  role: Role;
  sessionHash: string;
};

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Create a session row and set the cookie. */
export async function startSession(userId: string, orgId: string | null): Promise<void> {
  const token = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await query("INSERT INTO sessions (token_hash, user_id, active_org, expires_at) VALUES ($1, $2, $3, $4)", [
    hashToken(token),
    userId,
    orgId,
    expires,
  ]);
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
    `SELECT s.token_hash, s.active_org, u.id AS user_id, u.email, u.name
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
  const memberships = await query<{ org_id: string; name: string; role: Role }>(
    `SELECT m.org_id, o.name, m.role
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
  return {
    user,
    org: { id: active.org_id, name: active.name },
    role: active.role,
    sessionHash: s.token_hash,
  };
});

/** For pages: redirect to /login when signed out. */
export async function requireOrgPage(): Promise<OrgContext> {
  const ctx = await getOrgContext();
  if (!ctx) redirect("/login");
  return ctx;
}

export function isAdmin(role: Role): boolean {
  return role === "owner" || role === "admin";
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
