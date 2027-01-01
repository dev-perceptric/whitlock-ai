import "server-only";
import { notWalledSql, visibleVaultSql } from "./access";
import { withOrg } from "./db";

export type HitKind = "matter" | "chat" | "vault" | "document" | "workflow" | "review";
export type Hit = { kind: HitKind; id: string; title: string; sub: string; href: string };
type Row = { id: string; title: string; sub: string | null; vault_id?: string };

const FEW = 6;
const FILES = 8;

/** Each kind of thing to look for: $1 is the typed text as a LIKE pattern, $2 the person. In the order they are shown. */
const LOOKUPS: { kind: HitKind; sub: string; sql: string; href: (r: Row) => string }[] = [
  {
    kind: "matter",
    sub: "Matter",
    sql: `SELECT m.id, m.name AS title, nullif(concat_ws(' · ', nullif(m.number, ''), nullif(m.client, '')), '') AS sub FROM matters m
           WHERE (m.name ILIKE $1 OR m.number ILIKE $1 OR m.client ILIKE $1) AND ${notWalledSql("m.id", "$2")}
           ORDER BY (m.status = 'open') DESC, m.opened_at DESC LIMIT ${FEW}`,
    href: (r) => `/matters/${r.id}`,
  },
  {
    kind: "chat",
    sub: "Thread",
    sql: `SELECT c.id, c.title, v.name AS sub FROM chats c LEFT JOIN vaults v ON v.id = c.vault_id
           WHERE c.user_id = $2 AND c.title ILIKE $1 AND ${notWalledSql("c.matter_id", "$2")} ORDER BY c.updated_at DESC LIMIT ${FEW}`,
    href: (r) => `/chat/${r.id}`,
  },
  {
    kind: "vault",
    sub: "Vault",
    sql: `SELECT v.id, v.name AS title, NULL AS sub FROM vaults v WHERE v.name ILIKE $1 AND ${visibleVaultSql("v", "$2")} ORDER BY v.name LIMIT ${FEW}`,
    href: (r) => `/vault/${r.id}`,
  },
  {
    kind: "document",
    sub: "File",
    sql: `SELECT d.id, d.filename AS title, d.vault_id, v.name AS sub FROM documents d JOIN vaults v ON v.id = d.vault_id
           WHERE d.filename ILIKE $1 AND d.status = 'ready' AND ${visibleVaultSql("v", "$2")} ORDER BY d.created_at DESC LIMIT ${FILES}`,
    href: (r) => `/vault/${r.vault_id}/documents/${r.id}`,
  },
  {
    kind: "review",
    sub: "Review table",
    sql: `SELECT t.id, t.name AS title, t.vault_id, v.name AS sub FROM review_tables t JOIN vaults v ON v.id = t.vault_id
           WHERE t.name ILIKE $1 AND ${visibleVaultSql("v", "$2")} ORDER BY t.created_at DESC LIMIT ${FEW}`,
    href: (r) => `/vault/${r.vault_id}/review/${r.id}`,
  },
  {
    kind: "workflow",
    sub: "Workflow",
    sql: `SELECT id, name AS title, NULL AS sub FROM workflows WHERE NOT draft AND archived_at IS NULL AND name ILIKE $1 AND $2::uuid IS NOT NULL ORDER BY name LIMIT ${FEW}`,
    href: (r) => `/workflows/${r.id}`,
  },
];

/** Find anything the person may see by its title, for the search box. Matters also match on number and client. */
export async function searchEverything(orgId: string, userId: string, q: string): Promise<Hit[]> {
  // Matches \, % and _, which mean something to LIKE. Rejects plain letters.
  // https://regex101.com/?regex=%5B%5C%5C%25_%5D&flags=g&testString=50%25_off
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return withOrg(orgId, (db) =>
    LOOKUPS.reduce<Promise<Hit[]>>(async (prev, l) => {
      const found = await prev;
      const r = await db.query<Row>(l.sql, [like, userId]);
      return [...found, ...r.rows.map((x) => ({ kind: l.kind, id: x.id, title: x.title, sub: x.sub ?? l.sub, href: l.href(x) }))];
    }, Promise.resolve([])),
  );
}
