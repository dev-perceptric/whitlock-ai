import { notWalledSql, visibleVaultSql } from "@/lib/access";
import { withOrg } from "@/lib/db";
import { json, route } from "@/lib/http";

type Hit = { kind: "chat" | "vault" | "document" | "workflow" | "review"; id: string; title: string; sub: string; href: string };

/** Search titles across the firm for the command palette. */
export const GET = route(async (req, ctx) => {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  const hits = await withOrg(ctx.org.id, async (db) => {
    const out: Hit[] = [];
    const chats = await db.query<{ id: string; title: string; vault: string | null }>(
      `SELECT c.id, c.title, v.name AS vault FROM chats c LEFT JOIN vaults v ON v.id = c.vault_id
        WHERE c.user_id = $1 AND c.title ILIKE $2 AND ${notWalledSql("c.matter_id", "$1")} ORDER BY c.updated_at DESC LIMIT 6`,
      [ctx.user.id, like],
    );
    for (const c of chats.rows) out.push({ kind: "chat", id: c.id, title: c.title, sub: c.vault ?? "Thread", href: `/chat/${c.id}` });
    const vaults = await db.query<{ id: string; name: string }>(
      `SELECT v.id, v.name FROM vaults v WHERE v.name ILIKE $1 AND ${visibleVaultSql("v", "$2")} ORDER BY v.name LIMIT 6`,
      [like, ctx.user.id],
    );
    for (const v of vaults.rows) out.push({ kind: "vault", id: v.id, title: v.name, sub: "Vault", href: `/vault/${v.id}` });
    const docs = await db.query<{ id: string; filename: string; vault_id: string; vault: string }>(
      `SELECT d.id, d.filename, d.vault_id, v.name AS vault FROM documents d JOIN vaults v ON v.id = d.vault_id
        WHERE d.filename ILIKE $1 AND d.status = 'ready' AND ${visibleVaultSql("v", "$2")} ORDER BY d.created_at DESC LIMIT 8`,
      [like, ctx.user.id],
    );
    for (const d of docs.rows) out.push({ kind: "document", id: d.id, title: d.filename, sub: d.vault, href: `/vault/${d.vault_id}/documents/${d.id}` });
    const tables = await db.query<{ id: string; name: string; vault_id: string; vault: string }>(
      `SELECT t.id, t.name, t.vault_id, v.name AS vault FROM review_tables t JOIN vaults v ON v.id = t.vault_id
        WHERE t.name ILIKE $1 AND ${visibleVaultSql("v", "$2")} ORDER BY t.created_at DESC LIMIT 6`,
      [like, ctx.user.id],
    );
    for (const t of tables.rows) out.push({ kind: "review", id: t.id, title: t.name, sub: t.vault, href: `/vault/${t.vault_id}/review/${t.id}` });
    const wfs = await db.query<{ id: string; name: string }>("SELECT id, name FROM workflows WHERE NOT draft AND name ILIKE $1 ORDER BY name LIMIT 6", [like]);
    for (const w of wfs.rows) out.push({ kind: "workflow", id: w.id, title: w.name, sub: "Workflow", href: `/workflows/${w.id}` });
    return out;
  });
  return json({ hits });
});
