import "server-only";
import { isWalled, notWalledSql } from "./access";
import { audit } from "./audit";
import { query, withOrg, type Db } from "./db";
import { BAD_REQUEST, HttpError } from "./errors";

// When someone leaves, their matters, Vaults and threads can go to a colleague, so nothing is left without an owner.

export type Work = { matters: number; vaults: number; threads: number; rows: number; watches: number; workflows: number };
export type Handed = Work & { keptBack: number };

/** SQL that is true when $2, the new person, may see this Vault's matter. */
const openVault = (vaultCol: string) => `NOT EXISTS (SELECT 1 FROM vaults hv JOIN walls hw ON hw.matter_id = hv.matter_id WHERE hv.id = ${vaultCol} AND hw.user_id = $2)`;

/**
 * Each kind of work: which rows are in the leaver's name ($1), and how they move to the new person ($2).
 * Matters and Vaults move first, so the new person can open what follows.
 * Threads outside any matter or Vault stay as they are: they are the leaver's own notes.
 */
const KINDS: { key: keyof Work; from: string; move: string }[] = [
  {
    key: "matters",
    from: "matter_members x WHERE x.user_id = $1",
    move: `WITH gone AS (DELETE FROM matter_members x WHERE x.user_id = $1 AND ${notWalledSql("x.matter_id", "$2")} RETURNING x.org_id, x.matter_id, x.role)
           INSERT INTO matter_members (org_id, matter_id, user_id, role) SELECT org_id, matter_id, $2, role FROM gone
           ON CONFLICT (matter_id, user_id) DO UPDATE SET role = CASE WHEN EXCLUDED.role = 'lead' THEN 'lead' ELSE matter_members.role END`,
  },
  { key: "vaults", from: "vaults x WHERE x.created_by = $1", move: `UPDATE vaults x SET created_by = $2 WHERE x.created_by = $1 AND ${notWalledSql("x.matter_id", "$2")}` },
  {
    key: "threads",
    from: "chats x WHERE x.user_id = $1 AND (x.matter_id IS NOT NULL OR x.vault_id IS NOT NULL)",
    move: `UPDATE chats x SET user_id = $2 WHERE x.user_id = $1 AND (x.matter_id IS NOT NULL OR x.vault_id IS NOT NULL) AND ${notWalledSql("x.matter_id", "$2")} AND ${openVault("x.vault_id")}`,
  },
  {
    key: "rows",
    from: "review_assignments x WHERE x.user_id = $1",
    move: `UPDATE review_assignments x SET user_id = $2 WHERE x.user_id = $1 AND ${openVault("(SELECT t.vault_id FROM review_tables t WHERE t.id = x.table_id)")}`,
  },
  { key: "watches", from: "reg_watches x WHERE x.created_by = $1", move: "UPDATE reg_watches x SET created_by = $2 WHERE x.created_by = $1" },
  { key: "workflows", from: "workflows x WHERE x.created_by = $1 AND NOT x.draft AND x.archived_at IS NULL", move: "UPDATE workflows x SET created_by = $2 WHERE x.created_by = $1 AND NOT x.draft" },
];

/** Vault sharing moves along with the Vaults. It is not counted, because the Vault belongs to someone else. */
const MOVE_SHARES = `WITH gone AS (DELETE FROM vault_members x WHERE x.user_id = $1 AND ${openVault("x.vault_id")} RETURNING x.org_id, x.vault_id, x.role)
  INSERT INTO vault_members (org_id, vault_id, user_id, role) SELECT org_id, vault_id, $2, role FROM gone
  ON CONFLICT (vault_id, user_id) DO UPDATE SET role = CASE WHEN EXCLUDED.role = 'edit' THEN 'edit' ELSE vault_members.role END`;

async function eachKind(run: (k: (typeof KINDS)[number]) => Promise<number>): Promise<Work> {
  return KINDS.reduce<Promise<Work>>(async (prev, k) => ({ ...(await prev), [k.key]: await run(k) }), Promise.resolve({} as Work));
}

const workOf = (db: Db, userId: string): Promise<Work> => eachKind(async (k) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${k.from}`, [userId])).rows[0].n);

const isMember = async (orgId: string, userId: string) => (await query("SELECT 1 FROM memberships WHERE org_id = $1 AND user_id = $2", [orgId, userId])).length > 0;

/** What one member has in their name, to show before they are removed. */
export async function memberWork(orgId: string, userId: string): Promise<Work> {
  return withOrg(orgId, (db) => workOf(db, userId));
}

export type Left = { id: string; name: string; email: string; work: Work };

/** People who no longer work here and still have any kind of work in KINDS in their name. */
export async function leftBehind(orgId: string): Promise<Left[]> {
  return withOrg(orgId, async (db) => {
    const r = await db.query<{ id: string; name: string; email: string }>(
      `SELECT u.id, u.name, u.email FROM users u
        WHERE u.id IN (SELECT user_id FROM matter_members UNION SELECT created_by FROM vaults UNION SELECT user_id FROM review_assignments
                       UNION SELECT user_id FROM chats WHERE matter_id IS NOT NULL OR vault_id IS NOT NULL
                       UNION SELECT created_by FROM reg_watches UNION SELECT created_by FROM workflows WHERE NOT draft)
          AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.org_id = $1 AND m.user_id = u.id)
        ORDER BY u.name`,
      [orgId],
    );
    return r.rows.reduce<Promise<Left[]>>(async (prev, p) => [...(await prev), { ...p, work: await workOf(db, p.id) }], Promise.resolve([]));
  });
}

/**
 * Give a former member's work to a colleague. Nothing moves from someone who still works here, so private
 * threads can't be taken from them. Matters the new person is walled off from stay behind and are counted.
 */
export async function handOver(orgId: string, actorId: string, fromId: string, toId: string): Promise<Handed> {
  if (await isMember(orgId, fromId)) throw new HttpError(BAD_REQUEST, "This person still works here. Remove them from the firm first, then hand over their work.");
  if (!(await isMember(orgId, toId))) throw new HttpError(BAD_REQUEST, "Pick someone who works at your firm.");
  return withOrg(orgId, async (db) => {
    const kept = await db.query<{ matter_id: string }>(
      `SELECT DISTINCT matter_id FROM (
         SELECT matter_id FROM matter_members WHERE user_id = $1 UNION SELECT matter_id FROM vaults WHERE created_by = $1 UNION SELECT matter_id FROM chats WHERE user_id = $1
       ) x WHERE matter_id IS NOT NULL`,
      [fromId],
    );
    const walls = await kept.rows.reduce<Promise<number>>(async (n, m) => (await n) + ((await isWalled(db, toId, m.matter_id)) ? 1 : 0), Promise.resolve(0));
    const work = await eachKind(async (k) => (await db.query(k.move, [fromId, toId])).rowCount ?? 0);
    await db.query(MOVE_SHARES, [fromId, toId]);
    const names = await db.query<{ id: string; name: string }>("SELECT id, name FROM users WHERE id = ANY($1::uuid[])", [[fromId, toId]]);
    const nameOf = (id: string) => names.rows.find((u) => u.id === id)?.name ?? "";
    await audit(db, orgId, actorId, "member.handover", `${nameOf(fromId)} to ${nameOf(toId)}`, { from: fromId, to: toId, ...work, keptBack: walls });
    return { ...work, keptBack: walls };
  });
}
