import "server-only";
import { isUuid, withOrg, type Db } from "./db";
import { audit } from "./audit";
import { FORBIDDEN, HttpError, notFound } from "./errors";

// Who can see and change a Vault.
// - A "firm" Vault: everyone in the firm can see and edit it.
// - A "private" Vault: its creator, the people added to it, and firm admins.
//   People added with "view" can read it; "edit" can also upload, delete and run tables.
// - A "matter" Vault: like private, plus everyone on its matter's team.
// - Ethical walls come first: a person walled off from a Vault's matter cannot see it
//   at all, admins included. Each blocked try is written to the audit log.
// - A closed matter's Vaults are read-only for everyone.
// Row-Level Security still keeps firms apart; these checks work inside one firm.

export type VaultAccess = { see: boolean; edit: boolean; manage: boolean; closed?: boolean };

const NO_ACCESS: VaultAccess = { see: false, edit: false, manage: false };
const ADMIN_ROLES = ["owner", "admin"];

type VaultFacts = {
  visibility: string;
  created_by: string | null;
  matter_id: string | null;
  name: string;
  matter_status: string | null;
  member_role: string | null;
  firm_role: string | null;
  walled: boolean;
  on_team: boolean;
};

type Rule = (f: VaultFacts, manage: boolean) => { see: boolean; edit: boolean };

const VISIBILITY_RULES: Record<string, Rule> = {
  firm: () => ({ see: true, edit: true }),
  private: (f, manage) => ({ see: manage || !!f.member_role, edit: manage || f.member_role === "edit" }),
  matter: (f, manage) => ({ see: manage || f.on_team || !!f.member_role, edit: manage || f.on_team || f.member_role === "edit" }),
};

/** Write "wall.blocked" to the audit log on its own connection, so it is kept even if the request fails. */
export async function logWallBlock(db: Db, userId: string, what: string, detail: Record<string, unknown>): Promise<void> {
  const r = await db.query<{ org: string }>("SELECT current_setting('app.org_id', true) AS org");
  const orgId = r.rows[0]?.org;
  if (!isUuid(orgId)) return;
  try {
    await withOrg(orgId, (other) => audit(other, orgId, userId, "wall.blocked", what, detail));
  } catch (err) {
    console.error("wall audit failed", err);
  }
}

export async function vaultAccess(db: Db, userId: string, vaultId: string): Promise<VaultAccess> {
  const r = await db.query<VaultFacts>(
    `SELECT v.visibility, v.created_by, v.matter_id, v.name, mt.status AS matter_status,
            (SELECT m.role FROM vault_members m WHERE m.vault_id = v.id AND m.user_id = $2) AS member_role,
            (SELECT ms.role FROM memberships ms WHERE ms.org_id = v.org_id AND ms.user_id = $2) AS firm_role,
            EXISTS (SELECT 1 FROM walls w WHERE w.matter_id = v.matter_id AND w.user_id = $2) AS walled,
            EXISTS (SELECT 1 FROM matter_members mm WHERE mm.matter_id = v.matter_id AND mm.user_id = $2) AS on_team
       FROM vaults v LEFT JOIN matters mt ON mt.id = v.matter_id
      WHERE v.id = $1`,
    [vaultId, userId],
  );
  const v = r.rows[0];
  if (!v || !v.firm_role) return NO_ACCESS;
  if (v.walled) {
    await logWallBlock(db, userId, v.name, { vaultId, matterId: v.matter_id });
    return NO_ACCESS;
  }
  const manage = ADMIN_ROLES.includes(v.firm_role) || v.created_by === userId;
  const rule = VISIBILITY_RULES[v.visibility] ?? VISIBILITY_RULES.private;
  const base = rule(v, manage);
  if (v.matter_status === "closed") return { see: base.see, edit: false, manage: false, closed: true };
  return { ...base, manage };
}

/** True when the user is walled off from this matter. */
export async function isWalled(db: Db, userId: string, matterId: string | null): Promise<boolean> {
  if (!matterId) return false;
  const r = await db.query("SELECT 1 FROM walls WHERE matter_id = $1 AND user_id = $2", [matterId, userId]);
  return r.rows.length > 0;
}

/** Throw a 404 unless the matter exists and the user is not walled off from it. Blocked tries are logged. */
export async function requireMatter(db: Db, userId: string, matterId: string): Promise<{ id: string; name: string; status: string }> {
  const r = isUuid(matterId) ? await db.query<{ id: string; name: string; status: string }>("SELECT id, name, status FROM matters WHERE id = $1", [matterId]) : null;
  const m = r?.rows[0];
  if (!m) throw notFound("Matter");
  if (await isWalled(db, userId, m.id)) {
    await logWallBlock(db, userId, m.name, { matterId: m.id });
    throw notFound("Matter");
  }
  return m;
}

/** SQL condition: the user is not walled off from the matter in column `col` (which may be null). */
export function notWalledSql(col: string, param: string): string {
  return `NOT EXISTS (SELECT 1 FROM walls wl WHERE wl.matter_id = ${col} AND wl.user_id = ${param})`;
}

/**
 * SQL condition: the user is not walled off from a workflow run (alias `r`). It checks the matter the run
 * is filed under, and those its files belonged to when it started and belong to now.
 */
export function runNotWalledSql(r: string, param: string): string {
  return `NOT EXISTS (SELECT 1 FROM walls wl WHERE wl.user_id = ${param}
    AND (wl.matter_id = ${r}.matter_id OR wl.matter_id = ANY(${r}.file_matters) OR wl.matter_id = ANY(workflow_run_matters(${r}.inputs))))`;
}

export async function canSeeVault(db: Db, userId: string, vaultId: string): Promise<boolean> {
  return (await vaultAccess(db, userId, vaultId)).see;
}

export async function canEditVault(db: Db, userId: string, vaultId: string): Promise<boolean> {
  return (await vaultAccess(db, userId, vaultId)).edit;
}

/**
 * SQL condition that keeps only Vaults the user can see. `v` is the vaults
 * alias and `param` is the placeholder that holds the user id, like "$2".
 */
export function visibleVaultSql(v: string, param: string): string {
  return `(${notWalledSql(`${v}.matter_id`, param)} AND (${v}.visibility = 'firm' OR ${v}.created_by = ${param}
    OR EXISTS (SELECT 1 FROM vault_members vm WHERE vm.vault_id = ${v}.id AND vm.user_id = ${param})
    OR (${v}.visibility = 'matter' AND EXISTS (SELECT 1 FROM matter_members mm WHERE mm.matter_id = ${v}.matter_id AND mm.user_id = ${param}))
    OR EXISTS (SELECT 1 FROM memberships ms WHERE ms.org_id = ${v}.org_id AND ms.user_id = ${param} AND ms.role IN ('owner', 'admin'))))`;
}

/**
 * SQL condition: the user can see this document. `d` is the documents alias. `viewer` is their id, or null for
 * the firm's own export, which covers every file.
 */
export const visibleDocSql = (d: string, viewer: string): string =>
  `(${viewer}::uuid IS NULL OR EXISTS (SELECT 1 FROM vaults dv WHERE dv.id = ${d}.vault_id AND ${visibleVaultSql("dv", `${viewer}::uuid`)}))`;

/** No person: for work that runs without one. Sees only what the whole firm can. */
export const NOBODY = "00000000-0000-0000-0000-000000000000";

export type DocRow = { id: string; vault_id: string; folder_id: string | null; filename: string; mime_type: string; storage_key: string; status: string; version: number };

/** A document plus what the user may do with it, or null if they cannot see it. */
export async function documentAccess(db: Db, userId: string, documentId: string): Promise<{ doc: DocRow; access: VaultAccess } | null> {
  const r = await db.query<DocRow>(
    "SELECT id, vault_id, folder_id, filename, mime_type, storage_key, status, version FROM documents WHERE id = $1",
    [documentId],
  );
  const doc = r.rows[0];
  if (!doc) return null;
  const access = await vaultAccess(db, userId, doc.vault_id);
  return access.see ? { doc, access } : null;
}

export type Need = "see" | "edit" | "manage";

/**
 * The error for a missing right. People who can see a closed matter's Vault are told
 * it is closed; everyone else gets a 404 so nothing leaks.
 */
function denied(access: VaultAccess, need: Need, what: string): HttpError {
  if (need !== "see" && access.see && access.closed) {
    return new HttpError(FORBIDDEN, "This matter is closed. Reopen it to make changes.");
  }
  return notFound(what);
}

/** Throw a 404 unless the user has this access to the Vault. */
export async function requireVault(db: Db, userId: string, vaultId: string, need: Need): Promise<VaultAccess> {
  const access = isUuid(vaultId) ? await vaultAccess(db, userId, vaultId) : NO_ACCESS;
  if (!access[need]) throw denied(access, need, "Vault");
  return access;
}

/** Throw a 404 unless the user has this access to the document's Vault. */
export async function requireDoc(db: Db, userId: string, documentId: string, need: Need): Promise<DocRow> {
  const found = isUuid(documentId) ? await documentAccess(db, userId, documentId) : null;
  if (!found) throw notFound("Document");
  if (!found.access[need]) throw denied(found.access, need, "Document");
  return found.doc;
}

/** Throw a 404 unless the user has this access to the review table's Vault. */
export async function requireTable(db: Db, userId: string, tableId: string, need: Need): Promise<{ vault_id: string; name: string }> {
  const r = isUuid(tableId) ? await db.query<{ vault_id: string; name: string }>("SELECT vault_id, name FROM review_tables WHERE id = $1", [tableId]) : null;
  const t = r?.rows[0];
  if (!t) throw notFound("Table");
  const access = await vaultAccess(db, userId, t.vault_id);
  if (!access[need]) throw denied(access, need, "Table");
  return t;
}

/** Throw a 404 unless the user has this access to the folder's Vault. */
export async function requireFolder(db: Db, userId: string, folderId: string, need: Need): Promise<{ vault_id: string; name: string }> {
  const r = isUuid(folderId) ? await db.query<{ vault_id: string; name: string }>("SELECT vault_id, name FROM folders WHERE id = $1", [folderId]) : null;
  const f = r?.rows[0];
  if (!f) throw notFound("Folder");
  const access = await vaultAccess(db, userId, f.vault_id);
  if (!access[need]) throw denied(access, need, "Folder");
  return f;
}
