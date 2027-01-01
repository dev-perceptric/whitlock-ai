import "server-only";
import { isUuid, type Db } from "./db";
import { audit } from "./audit";
import { isAdmin, type Role } from "./roles";
import { notWalledSql, requireMatter, requireVault, runNotWalledSql, visibleVaultSql } from "./access";
import { BAD_REQUEST, FORBIDDEN, HttpError, notFound, str } from "./errors";
import { logActivity } from "./spaces";

// Matters: one client case or deal. Vaults, threads and workflow runs can be filed
// under a matter. Review tables follow their Vault. A matter has a team (leads and
// members) and can have an ethical wall that blocks named people from all of it.

export type MatterRow = {
  id: string;
  number: string;
  name: string;
  client: string;
  status: "open" | "closed";
  opened_at: Date;
  closed_at: Date | null;
  hold: boolean;
  hold_reason: string;
  hold_at: Date | null;
  client_side: string;
};

export type MatterListRow = MatterRow & { vaults: number; team: number };

const NUMBER_MAX = 40;
const NAME_MAX = 160;
const CLIENT_MAX = 160;
const REASON_MAX = 300;
const LIST_LIMIT = 300;
export const MAX_TEAM = 200;

export function matterInput(body: Record<string, unknown>): { number: string; name: string; client: string } {
  return {
    number: str(body.number, "Matter number", NUMBER_MAX, false),
    name: str(body.name, "Matter name", NAME_MAX),
    client: str(body.client, "Client", CLIENT_MAX, false),
  };
}

export function wallReason(value: unknown): string {
  return str(value, "Reason", REASON_MAX, false);
}

/** Matters the user may see (every matter except ones they are walled off from). */
export async function listMatters(db: Db, userId: string, q = "", status = ""): Promise<MatterListRow[]> {
  // Accepts: the characters LIKE treats as special, as in "50%_off\\". Rejects: plain letters, as in "lease".
  // https://regex101.com/?regex=%5B%5C%5C%25_%5D&flags=g&testString=50%25_off%5C
  const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  const r = await db.query<MatterListRow>(
    `SELECT m.id, m.number, m.name, m.client, m.status, m.opened_at, m.closed_at, m.client_side,
            (SELECT count(*)::int FROM vaults v WHERE v.matter_id = m.id AND ${visibleVaultSql("v", "$1")}) AS vaults,
            (SELECT count(*)::int FROM matter_members mm WHERE mm.matter_id = m.id) AS team
       FROM matters m
      WHERE ${notWalledSql("m.id", "$1")}
        AND (m.name ILIKE $2 OR m.number ILIKE $2 OR m.client ILIKE $2)
        AND ($3 = '' OR m.status = $3)
      ORDER BY m.status, m.opened_at DESC
      LIMIT ${LIST_LIMIT}`,
    [userId, like, status],
  );
  return r.rows;
}

/** True when the user may change the matter: a firm admin or one of its leads. */
export async function canLead(db: Db, userId: string, role: Role, matterId: string): Promise<boolean> {
  if (isAdmin(role)) return true;
  const r = await db.query("SELECT 1 FROM matter_members WHERE matter_id = $1 AND user_id = $2 AND role = 'lead'", [matterId, userId]);
  return r.rows.length > 0;
}

/** Throw a 404 if the matter is out of reach, or a 403 if the user cannot change it. */
export async function requireLead(db: Db, userId: string, role: Role, matterId: string): Promise<MatterRow> {
  await requireMatter(db, userId, matterId);
  if (!(await canLead(db, userId, role, matterId))) throw new HttpError(FORBIDDEN, "Only the matter's leads or a firm admin can do this.");
  return (await getMatter(db, matterId))!;
}

export async function getMatter(db: Db, matterId: string): Promise<MatterRow | null> {
  if (!isUuid(matterId)) return null;
  const r = await db.query<MatterRow>("SELECT id, number, name, client, status, opened_at, closed_at, hold, hold_reason, hold_at, client_side FROM matters WHERE id = $1", [matterId]);
  return r.rows[0] ?? null;
}

/** An open matter the user can file work under, or a 4xx. */
export async function requireOpenMatter(db: Db, userId: string, matterId: string): Promise<MatterRow> {
  await requireMatter(db, userId, matterId);
  const m = (await getMatter(db, matterId))!;
  if (m.status === "closed") throw new HttpError(BAD_REQUEST, "This matter is closed. Reopen it first.");
  return m;
}

/** Take a Vault's files, threads and drafts out of the Spaces of any matter but this one. Returns how many were taken out. */
async function unshareVault(db: Db, orgId: string, userId: string, vaultId: string, matterId: string | null): Promise<number> {
  const r = await db.query<{ space_id: string; kind: string; label: string }>(
    `DELETE FROM space_items i USING spaces s
      WHERE s.id = i.space_id AND s.matter_id IS DISTINCT FROM $2::uuid
        AND (i.document_id IN (SELECT id FROM documents WHERE vault_id = $1)
          OR i.chat_id IN (SELECT id FROM chats WHERE vault_id = $1)
          OR i.message_id IN (SELECT m.id FROM messages m JOIN chats c ON c.id = m.chat_id WHERE c.vault_id = $1))
      RETURNING i.space_id, i.kind,
        COALESCE((SELECT filename FROM documents WHERE id = i.document_id), (SELECT title FROM chats WHERE id = i.chat_id), '') AS label`,
    [vaultId, matterId],
  );
  for (const x of r.rows) await logActivity(db, orgId, x.space_id, { userId }, `${x.kind}.removed`, x.label);
  return r.rows.length;
}

/**
 * File a Vault (and its threads) under a matter, or take it out (null). What was shared in the old
 * matter's Spaces is taken out of them. Returns how many shared items that was.
 */
export async function fileVault(db: Db, orgId: string, userId: string, vaultId: string, matterId: string | null): Promise<number> {
  await requireVault(db, userId, vaultId, "manage");
  const m = matterId ? await requireOpenMatter(db, userId, matterId) : null;
  // Moving it would hide the case and its deadline from the matter's team.
  const records = await db.query("SELECT 1 FROM injury_cases WHERE vault_id = $1 AND matter_id IS DISTINCT FROM $2", [vaultId, matterId]);
  if (records.rows.length) throw new HttpError(BAD_REQUEST, "This Vault holds the medical records of an injury case, so it stays with that matter.");
  // A Vault shared with "the matter team" goes back to private when it leaves its matter.
  await db.query("UPDATE vaults SET matter_id = $2, visibility = CASE WHEN $2::uuid IS NULL AND visibility = 'matter' THEN 'private' ELSE visibility END WHERE id = $1", [vaultId, matterId]);
  await db.query("UPDATE chats SET matter_id = $2 WHERE vault_id = $1", [vaultId, matterId]);
  const name = (await db.query<{ name: string }>("SELECT name FROM vaults WHERE id = $1", [vaultId])).rows[0]?.name ?? "";
  const unshared = await unshareVault(db, orgId, userId, vaultId, matterId);
  await audit(db, orgId, userId, "vault.matter", name, { vaultId, matterId, matter: m?.name ?? null, unshared });
  return unshared;
}

export type TeamMember = { user_id: string; name: string; email: string; role: "lead" | "member" };
export type WallEntry = { user_id: string; name: string; email: string; reason: string; created_at: Date };

export async function matterTeam(db: Db, matterId: string): Promise<TeamMember[]> {
  const r = await db.query<TeamMember>(
    `SELECT mm.user_id, u.name, u.email, mm.role FROM matter_members mm JOIN users u ON u.id = mm.user_id
      WHERE mm.matter_id = $1 ORDER BY mm.role, u.name`,
    [matterId],
  );
  return r.rows;
}

export async function matterWalls(db: Db, matterId: string): Promise<WallEntry[]> {
  const r = await db.query<WallEntry>(
    `SELECT w.user_id, u.name, u.email, w.reason, w.created_at FROM walls w JOIN users u ON u.id = w.user_id
      WHERE w.matter_id = $1 ORDER BY u.name`,
    [matterId],
  );
  return r.rows;
}

/** Everything filed under a matter that this user can see. */
export async function matterWork(db: Db, userId: string, matterId: string) {
  const vaults = await db.query<{ id: string; name: string; visibility: string; docs: number }>(
    `SELECT v.id, v.name, v.visibility, (SELECT count(*)::int FROM documents d WHERE d.vault_id = v.id) AS docs
       FROM vaults v WHERE v.matter_id = $1 AND ${visibleVaultSql("v", "$2")} ORDER BY v.name`,
    [matterId, userId],
  );
  const tables = await db.query<{ id: string; name: string; vault_id: string; vault: string }>(
    `SELECT t.id, t.name, t.vault_id, v.name AS vault FROM review_tables t JOIN vaults v ON v.id = t.vault_id
      WHERE v.matter_id = $1 AND ${visibleVaultSql("v", "$2")} ORDER BY t.created_at DESC`,
    [matterId, userId],
  );
  const threads = await db.query<{ id: string; title: string; updated_at: Date; mine: boolean }>(
    `SELECT c.id, c.title, c.updated_at, c.user_id = $2 AS mine FROM chats c LEFT JOIN vaults v ON v.id = c.vault_id
      WHERE c.matter_id = $1 AND (c.user_id = $2 OR (c.shared AND (c.vault_id IS NULL OR ${visibleVaultSql("v", "$2")})))
      ORDER BY c.updated_at DESC LIMIT 100`,
    [matterId, userId],
  );
  const runs = await db.query<{ id: string; workflow: string; status: string; created_at: Date }>(
    `SELECT r.id, w.name AS workflow, r.status, r.created_at FROM workflow_runs r JOIN workflows w ON w.id = r.workflow_id
      WHERE r.matter_id = $1 AND r.created_by = $2 AND ${runNotWalledSql("r", "$2")} ORDER BY r.created_at DESC LIMIT 50`,
    [matterId, userId],
  );
  return { vaults: vaults.rows, tables: tables.rows, threads: threads.rows, runs: runs.rows };
}

/** Everyone in the firm, by name, for the pickers that add people. */
export async function firmPeople(db: Db, orgId: string): Promise<{ id: string; name: string; email: string }[]> {
  const r = await db.query<{ id: string; name: string; email: string }>("SELECT u.id, u.name, u.email FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = $1 ORDER BY lower(u.name)", [orgId]);
  return r.rows;
}

/** Check that every id is a person in this firm. */
export async function requireFirmUsers(db: Db, orgId: string, ids: string[]): Promise<void> {
  if (!ids.every(isUuid)) throw new HttpError(BAD_REQUEST, "Everyone you add must be in this firm.");
  const r = await db.query<{ user_id: string }>("SELECT user_id FROM memberships WHERE org_id = $1 AND user_id = ANY($2::uuid[])", [orgId, ids]);
  if (new Set(r.rows.map((x) => x.user_id)).size !== new Set(ids).size) throw new HttpError(BAD_REQUEST, "Everyone you add must be in this firm.");
}

const TEAM_ROLES = new Set(["lead", "member"]);

/** The people and roles in a request, one row per person. */
export function teamInput(value: unknown): { userId: string; role: string }[] {
  const rows = (Array.isArray(value) ? value.slice(0, MAX_TEAM) : [])
    .map((m) => (m ?? {}) as Record<string, unknown>)
    .filter((m) => typeof m.userId === "string" && TEAM_ROLES.has(String(m.role)))
    .map((m) => ({ userId: String(m.userId), role: String(m.role) }));
  return [...new Map(rows.map((r) => [r.userId, r])).values()];
}

/** Replace a matter's team. It needs a lead, and nobody behind the matter's wall. */
export async function setTeam(db: Db, orgId: string, userId: string, matter: { id: string; name: string }, wanted: { userId: string; role: string }[]): Promise<void> {
  if (!wanted.some((w) => w.role === "lead")) throw new HttpError(BAD_REQUEST, "A matter needs at least one lead.");
  const ids = wanted.map((w) => w.userId);
  await requireFirmUsers(db, orgId, ids);
  const walled = await db.query("SELECT 1 FROM walls WHERE matter_id = $1 AND user_id = ANY($2::uuid[])", [matter.id, ids]);
  if (walled.rows.length) throw new HttpError(BAD_REQUEST, "Someone you added is behind this matter's ethical wall.");
  await db.query("DELETE FROM matter_members WHERE matter_id = $1", [matter.id]);
  await db.query(
    `INSERT INTO matter_members (org_id, matter_id, user_id, role, added_by)
     SELECT $1, $2, w.user_id, w.role, $3 FROM unnest($4::uuid[], $5::text[]) AS w(user_id, role)`,
    [orgId, matter.id, userId, ids, wanted.map((w) => w.role)],
  );
  await audit(db, orgId, userId, "matter.team", matter.name, { matterId: matter.id, members: wanted.length });
}

export { notFound };

/** Put a matter on legal hold, or lift the hold. Admins only (checked by the route). */
export async function setHold(db: Db, orgId: string, userId: string, matterId: string, on: boolean, reason: string): Promise<MatterRow> {
  await requireMatter(db, userId, matterId);
  const m = (await getMatter(db, matterId))!;
  await db.query(
    "UPDATE matters SET hold = $2, hold_reason = $3, hold_by = CASE WHEN $2 THEN $4::uuid END, hold_at = CASE WHEN $2 THEN now() END WHERE id = $1",
    [matterId, on, on ? reason.slice(0, REASON_MAX) : "", userId],
  );
  await audit(db, orgId, userId, on ? "matter.hold" : "matter.hold_lifted", m.name, { matterId, reason: on ? reason : "" });
  return (await getMatter(db, matterId)) as MatterRow;
}
