import "server-only";
import type { Db } from "./db";

// Who can see and change a Vault.
// - A "firm" Vault: everyone in the firm can see and edit it.
// - A "private" Vault: its creator, the people added to it, and firm admins.
//   People added with "view" can read it; "edit" can also upload, delete and run tables.
// Row-Level Security still keeps firms apart; these checks work inside one firm.

export type VaultAccess = { see: boolean; edit: boolean; manage: boolean };

const NO_ACCESS: VaultAccess = { see: false, edit: false, manage: false };
const ADMIN_ROLES = ["owner", "admin"];

export async function vaultAccess(db: Db, userId: string, vaultId: string): Promise<VaultAccess> {
  const r = await db.query<{ visibility: string; created_by: string | null; member_role: string | null; firm_role: string | null }>(
    `SELECT v.visibility, v.created_by,
            (SELECT m.role FROM vault_members m WHERE m.vault_id = v.id AND m.user_id = $2) AS member_role,
            (SELECT ms.role FROM memberships ms WHERE ms.org_id = v.org_id AND ms.user_id = $2) AS firm_role
       FROM vaults v WHERE v.id = $1`,
    [vaultId, userId],
  );
  const v = r.rows[0];
  if (!v || !v.firm_role) return NO_ACCESS;
  const admin = ADMIN_ROLES.includes(v.firm_role);
  const creator = v.created_by === userId;
  const manage = admin || creator;
  if (v.visibility === "firm") return { see: true, edit: true, manage };
  return { see: manage || !!v.member_role, edit: manage || v.member_role === "edit", manage };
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
  return `(${v}.visibility = 'firm' OR ${v}.created_by = ${param}
    OR EXISTS (SELECT 1 FROM vault_members vm WHERE vm.vault_id = ${v}.id AND vm.user_id = ${param})
    OR EXISTS (SELECT 1 FROM memberships ms WHERE ms.org_id = ${v}.org_id AND ms.user_id = ${param} AND ms.role IN ('owner', 'admin')))`;
}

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
