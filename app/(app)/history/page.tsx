import { notWalledSql, visibleVaultSql } from "@/lib/access";
import Link from "next/link";
import { Archive, MessageSquare, Search, Users } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { query, withOrg } from "@/lib/db";
import { anyFilter, FILE_BUCKETS, historyChoices, listHistory, readFilters } from "@/lib/history";
import { EmptyState } from "@/components/EmptyState";

export const metadata = { title: "History · Whitlock" };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireOrgPage();
  const f = readFilters(await searchParams);
  const { q, vault } = f;
  const chats = await listHistory(ctx.org.id, ctx.user.id, f);
  const { vaults, matters } = await historyChoices(ctx.org.id, ctx.user.id);
  const shared = await withOrg(ctx.org.id, async (db) => {
    const like = `%${q.split("\\").join("\\\\").split("%").join("\\%").split("_").join("\\_")}%`;
    // Threads other people shared with the firm, in Vaults this user can see.
    const r = await db.query<{ id: string; title: string; updated_at: Date; vault: string | null; owner_id: string }>(
      `SELECT c.id, c.title, c.updated_at, v.name AS vault, c.user_id AS owner_id
         FROM chats c LEFT JOIN vaults v ON v.id = c.vault_id
        WHERE c.shared AND c.user_id <> $1 AND c.title ILIKE $2 AND (c.vault_id IS NULL OR ${visibleVaultSql("v", "$1")}) AND ${notWalledSql("c.matter_id", "$1")}
        ORDER BY c.updated_at DESC LIMIT 50`,
      [ctx.user.id, like],
    );
    return r.rows;
  });

  const ownerRows = shared.length
    ? await query<{ id: string; name: string }>("SELECT id, name FROM users WHERE id = ANY($1::uuid[])", [Array.from(new Set(shared.map((c) => c.owner_id)))])
    : [];
  const owners = new Map(ownerRows.map((u) => [u.id, u.name]));

  const bare = !chats.length && !anyFilter(f);

  return (
    <div className="page">
      <div className="topbar" />
      <div className="title-row">
        <h1 className="title">History</h1>
      </div>
      <p className="lede">Your past threads. Only you can see them unless you share one with the firm.</p>
      {!bare && (
        <form className="hist-filters" data-testid="history-filters">
          <div className="rel" style={{ flex: 1, minWidth: 220 }}>
            <Search size={15} style={{ position: "absolute", left: 11, top: 11, color: "var(--muted)" }} />
            <input type="search" name="q" defaultValue={q} placeholder="Search threads" style={{ paddingLeft: 32 }} aria-label="Search threads" />
          </div>
          <select name="vault" defaultValue={vault} aria-label="Vault">
            <option value="">All Vaults</option>
            {vaults.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          <select name="matter" defaultValue={f.matter} aria-label="Matter">
            <option value="">All matters</option>
            {matters.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <select name="files" defaultValue={f.files} aria-label="Number of files">
            {Object.entries(FILE_BUCKETS).map(([k, b]) => (
              <option key={k} value={k}>
                {b.label}
              </option>
            ))}
          </select>
          <label className="small muted hist-date">
            From <input type="date" name="from" defaultValue={f.from} aria-label="From date" />
          </label>
          <label className="small muted hist-date">
            To <input type="date" name="to" defaultValue={f.to} aria-label="To date" />
          </label>
          <button className="btn secondary" type="submit">
            Filter
          </button>
          {anyFilter(f) && (
            <Link className="btn ghost" href="/history">
              Clear
            </Link>
          )}
        </form>
      )}
      {chats.length === 0 ? (
        <EmptyState
          figure="thread"
          title={bare ? "No threads yet" : "No matching threads"}
          action={
            <Link className="btn" href="/chat">
              Start a new thread
            </Link>
          }
        />
      ) : (
        <table className="dtable">
          <thead>
            <tr>
              <th>Thread</th>
              <th>Vault</th>
              <th>Matter</th>
              <th className="num">Files</th>
              <th className="num">Messages</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {chats.map((c) => (
              <tr key={c.id} data-testid="history-row">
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
                <td>{c.matter ? <span className="small">{c.matter}</span> : <span className="dim">—</span>}</td>
                <td className="num">{c.files}</td>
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
