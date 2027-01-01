import "server-only";
import { query, setOrg, withTx, type Db } from "./db";
import { audit } from "./audit";
import { hashPassword, normalizeEmail } from "./passwords";
import { seedWorkflows } from "./workflows";
import { seedLibrary } from "./library";
import { FORBIDDEN, HttpError } from "./errors";
import { caseLawReady } from "./case-law";
import type { OutsideSources } from "./sources";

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
    const org = await db.query<{ id: string }>(`INSERT INTO organizations (name, settings) VALUES ($1, '{"web": true, "edgar": true, "library": true, "gallery": true, "agreements": true}'::jsonb) RETURNING id`, [input.firm]);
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

export const SWITCHES = ["web", "edgar", "caselaw", "eulaw", "statutes", "connectors", "spaces", "addin"] as const;
export type Switch = (typeof SWITCHES)[number];
export type FirmSettings = Record<Switch, boolean>;

export const SWITCH_NAMES: Record<Switch, string> = {
  web: "Web search",
  edgar: "SEC filings",
  caselaw: "US case law",
  eulaw: "EU law",
  statutes: "US Code and CFR",
  connectors: "File connectors (Google Drive, OneDrive, iManage, NetDocuments)",
  spaces: "Spaces",
  addin: "Office add-ins (Word and Outlook)",
};

/** Firm-wide switches. Each is on unless an admin turns it off. */
export async function getFirmSettings(orgId: string): Promise<FirmSettings> {
  const rows = await query<{ settings: Partial<FirmSettings> }>("SELECT settings FROM organizations WHERE id = $1", [orgId]);
  const s = rows[0]?.settings ?? {};
  return Object.fromEntries(SWITCHES.map((k) => [k, s[k] !== false])) as FirmSettings;
}

export async function setFirmSettings(orgId: string, userId: string, next: FirmSettings): Promise<void> {
  await withTx(async (db) => {
    await db.query("UPDATE organizations SET settings = settings || $2::jsonb WHERE id = $1", [orgId, JSON.stringify(next)]);
    await setOrg(db, orgId);
    const text = SWITCHES.map((k) => `${SWITCH_NAMES[k]} ${next[k] ? "on" : "off"}`).join(", ");
    await audit(db, orgId, userId, "firm.settings", text, { ...next });
  });
}

/** The outside sources threads may use: on for the firm, and set up on this server. */
export async function outsideAllowed(orgId: string): Promise<OutsideSources> {
  const s = await getFirmSettings(orgId);
  return { web: s.web, edgar: s.edgar, caselaw: s.caselaw && (await caseLawReady()), eulaw: s.eulaw, statutes: s.statutes };
}

// API paths that belong to a switch. A path matches its prefix exactly or with more after a slash; ":id" stands for any one part.
const SWITCH_PATHS: { prefix: string; key: Switch }[] = [
  { prefix: "/api/spaces", key: "spaces" },
  { prefix: "/api/guest", key: "spaces" },
  { prefix: "/api/connectors", key: "connectors" },
  { prefix: "/api/connections", key: "connectors" },
  { prefix: "/api/inbox/check", key: "connectors" },
  { prefix: "/api/vaults/:id/import", key: "connectors" },
  { prefix: "/api/vaults/:id/import-app", key: "connectors" },
  { prefix: "/api/matters/:id/dms", key: "connectors" },
  { prefix: "/api/dms-links", key: "connectors" },
  { prefix: "/api/documents/:id/save-to-dms", key: "connectors" },
  { prefix: "/api/word", key: "addin" },
  { prefix: "/api/outlook", key: "addin" },
  { prefix: "/api/citations", key: "caselaw" },
];

export function switchForPath(path: string): Switch | null {
  const parts = path.split("/");
  const matches = (prefix: string) => prefix.split("/").every((want, i) => want === parts[i] || (want === ":id" && Boolean(parts[i])));
  return SWITCH_PATHS.find((p) => matches(p.prefix))?.key ?? null;
}

/** Refuse a request to a feature the firm turned off. */
export async function assertSwitchOn(orgId: string, req: Request): Promise<void> {
  const key = switchForPath(new URL(req.url).pathname);
  // Taking a connection away stays possible while connectors are off.
  if (!key || (key === "connectors" && req.method === "DELETE")) return;
  await requireSwitch(orgId, key);
}

/** Refuse work that uses a feature the firm turned off, whichever page or job asked for it. */
export async function requireSwitch(orgId: string, key: Switch): Promise<void> {
  const settings = await getFirmSettings(orgId);
  if (!settings[key]) throw new HttpError(FORBIDDEN, `${SWITCH_NAMES[key]} is turned off for this firm. An admin can turn it on in Settings.`);
}

export type SecuritySettings = { require_mfa: boolean; session_hours: number; idle_minutes: number | null };

export async function securitySettings(orgId: string): Promise<SecuritySettings> {
  const rows = await query<SecuritySettings>("SELECT require_mfa, session_hours, idle_minutes FROM organizations WHERE id = $1", [orgId]);
  return rows[0];
}
