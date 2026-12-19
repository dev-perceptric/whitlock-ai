import { notWalledSql, visibleVaultSql } from "@/lib/access";
import Link from "next/link";
import { Archive, MessageSquare, Search, Users } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, query, withOrg } from "@/lib/db";

export const metadata = { title: "History · Whitlock" };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ q?: string; vault?: string }> }) {
  const sp = await searchParams;
  const ctx = await requireOrgPage();
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const vault = isUuid(sp.vault) ? sp.vault : "";
  const { chats, vaults, shared } = await withOrg(ctx.org.id, async (db) => {
    const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    const chats = await db.query<{ id: string; title: string; updated_at: Date; vault_id: string | null; vault: string | null; messages: number }>(
      `SELECT c.id, c.title, c.updated_at, c.vault_id, v.name AS vault,
              (SELECT count(*)::int FROM messages m WHERE m.chat_id = c.id) AS messages
         FROM chats c LEFT JOIN vaults v ON v.id = c.vault_id
        WHERE c.user_id = $1 AND c.title ILIKE $2 AND ($3 = '' OR c.vault_id::text = $3) AND ${notWalledSql("c.matter_id", "$1")}
        ORDER BY c.updated_at DESC LIMIT 200`,
      [ctx.user.id, like, vault],
    );
    const vaults = await db.query<{ id: string; name: string }>(`SELECT v.id, v.name FROM vaults v WHERE ${visibleVaultSql("v", "$1")} ORDER BY v.name`, [ctx.user.id]);
    // Threads other people shared with the firm, in Vaults this user can see.
    const shared = await db.query<{ id: string; title: string; updated_at: Date; vault: string | null; owner_id: string }>(
      `SELECT c.id, c.title, c.updated_at, v.name AS vault, c.user_id AS owner_id
         FROM chats c LEFT JOIN vaults v ON v.id = c.vault_id
        WHERE c.shared AND c.user_id <> $1 AND c.title ILIKE $2 AND (c.vault_id IS NULL OR ${visibleVaultSql("v", "$1")}) AND ${notWalledSql("c.matter_id", "$1")}
        ORDER BY c.updated_at DESC LIMIT 50`,
      [ctx.user.id, like],
    );
    return { chats: chats.rows, vaults: vaults.rows, shared: shared.rows };
  });

  const ownerRows = shared.length
    ? await query<{ id: string; name: string }>("SELECT id, name FROM users WHERE id = ANY($1::uuid[])", [Array.from(new Set(shared.map((c) => c.owner_id)))])
    : [];
  const owners = new Map(ownerRows.map((u) => [u.id, u.name]));

  return (
    <div className="page">
      <div className="topbar" />
      <div className="title-row">
        <h1 className="title">History</h1>
      </div>
      <p className="lede">Your past threads. Only you can see them unless you share one with the firm.</p>
      <form className="row" style={{ marginBottom: 16, flexWrap: "nowrap" }}>
        <div className="rel" style={{ flex: 1 }}>
          <Search size={15} style={{ position: "absolute", left: 11, top: 11, color: "var(--muted)" }} />
          <input type="search" name="q" defaultValue={q} placeholder="Search threads" style={{ paddingLeft: 32 }} aria-label="Search threads" />
        </div>
        <select name="vault" defaultValue={vault} style={{ width: 240 }} aria-label="Vault">
          <option value="">All Vaults</option>
          {vaults.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
        <button className="btn secondary" type="submit">
          Filter
        </button>
      </form>
      {chats.length === 0 ? (
        <div className="empty">
          <div className="em-title">{q || vault ? "No matching threads" : "No threads yet"}</div>
          <Link href="/chat">Start a new thread</Link>
        </div>
      ) : (
        <table className="dtable">
          <thead>
            <tr>
              <th>Thread</th>
              <th>Vault</th>
              <th className="num">Messages</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {chats.map((c) => (
              <tr key={c.id}>
                <td style={{ maxWidth: 520 }}>
                  <Link href={`/chat/${c.id}`} className="name">
                    <MessageSquare size={15} style={{ color: "var(--muted)" }} />
                    <span>{c.title}</span>
                  </Link>
                </td>
                <td>
                  {c.vault ? (
                    <span className="pill">
                      <Archive size={12} /> {c.vault}
                    </span>
                  ) : (
                    <span className="dim">—</span>
                  )}
                </td>
                <td className="num">{c.messages}</td>
                <td className="dim">{c.updated_at.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {shared.length > 0 && (
        <>
          <h2 className="section-title">Shared with the firm</h2>
          <table className="dtable">
            <thead>
              <tr>
                <th>Thread</th>
                <th>Shared by</th>
                <th>Vault</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {shared.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/chat/${c.id}`} className="name">
                      <Users size={15} className="rp-ic" />
                      <span>{c.title}</span>
                    </Link>
                  </td>
                  <td>{owners.get(c.owner_id) ?? ""}</td>
                  <td>{c.vault ?? <span className="dim">—</span>}</td>
                  <td className="dim">{c.updated_at.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
