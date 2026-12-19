import "server-only";
import type { Db } from "./db";
import { visibleVaultSql } from "./access";

/** Firm members other than the current user, for the "who else can change it" picker. */
export async function otherMembers(db: Db, orgId: string, userId: string): Promise<{ id: string; name: string }[]> {
  const r = await db.query<{ id: string; name: string }>(
    "SELECT u.id, u.name FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = $1 AND u.id <> $2 ORDER BY lower(u.name)",
    [orgId, userId],
  );
  return r.rows;
}

/** Vaults the user can see, for picking where to run a playbook table. */
export async function visibleVaults(db: Db, userId: string): Promise<{ id: string; name: string }[]> {
  const r = await db.query<{ id: string; name: string }>(`SELECT v.id, v.name FROM vaults v WHERE ${visibleVaultSql("v", "$1")} ORDER BY lower(v.name)`, [userId]);
  return r.rows;
}
