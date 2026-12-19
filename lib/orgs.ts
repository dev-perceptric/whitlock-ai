import "server-only";
import { query, setOrg, withTx, type Db } from "./db";
import { audit } from "./audit";
import { hashPassword, normalizeEmail } from "./passwords";
import { seedWorkflows } from "./workflows";
import { seedLibrary } from "./library";

/** Sign-up: create a firm, its first user (owner), and starter workflows. */
export async function createFirmWithOwner(input: {
  firm: string;
  name: string;
  email: string;
  password: string;
}): Promise<{ userId: string; orgId: string } | { error: string }> {
  const email = normalizeEmail(input.email);
  const existing = await query("SELECT 1 FROM users WHERE email = $1", [email]);
  if (existing.length) return { error: "An account with this email already exists. Sign in instead." };
  const passwordHash = await hashPassword(input.password);
  return withTx(async (db) => {
    const user = await db.query<{ id: string }>(
      "INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id",
      [email, input.name, passwordHash],
    );
    const org = await db.query<{ id: string }>(`INSERT INTO organizations (name, settings) VALUES ($1, '{"web": true, "edgar": true, "library": true, "gallery": true}'::jsonb) RETURNING id`, [input.firm]);
    const userId = user.rows[0].id;
    const orgId = org.rows[0].id;
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner')", [orgId, userId]);
    await setOrg(db, orgId);
    await seedWorkflows(db, orgId, userId);
    await seedLibrary(db, orgId);
    await audit(db, orgId, userId, "firm.created", input.firm);
    return { userId, orgId };
  });
}

export async function listMembers(orgId: string) {
  return query<{ user_id: string; name: string; email: string; role: string; created_at: Date; two_step: boolean }>(
    `SELECT u.id AS user_id, u.name, u.email, m.role, m.created_at, (u.totp_enabled_at IS NOT NULL) AS two_step
       FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.org_id = $1 ORDER BY m.created_at`,
    [orgId],
  );
}

export type FirmSettings = { web: boolean; edgar: boolean };

/** Firm-wide switches for outside sources. Both are on unless an admin turns them off. */
export async function getFirmSettings(orgId: string): Promise<FirmSettings> {
  const rows = await query<{ settings: Partial<FirmSettings> }>("SELECT settings FROM organizations WHERE id = $1", [orgId]);
  const s = rows[0]?.settings ?? {};
  return { web: s.web !== false, edgar: s.edgar !== false };
}

export async function setFirmSettings(orgId: string, userId: string, next: FirmSettings): Promise<void> {
  await withTx(async (db) => {
    await db.query("UPDATE organizations SET settings = settings || $2::jsonb WHERE id = $1", [orgId, JSON.stringify(next)]);
    await setOrg(db, orgId);
    await audit(db, orgId, userId, "firm.settings", `Web search ${next.web ? "on" : "off"}, SEC filings ${next.edgar ? "on" : "off"}`, { ...next });
  });
}

export type SecuritySettings = { require_mfa: boolean; session_hours: number; idle_minutes: number | null };

export async function securitySettings(orgId: string): Promise<SecuritySettings> {
  const rows = await query<SecuritySettings>("SELECT require_mfa, session_hours, idle_minutes FROM organizations WHERE id = $1", [orgId]);
  return rows[0];
}
