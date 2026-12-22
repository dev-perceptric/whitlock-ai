import { notWalledSql, visibleVaultSql } from "@/lib/access";
import Link from "next/link";
import { Archive, Briefcase, Files, MessageSquare, MessagesSquare, Users, X } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { query, withOrg } from "@/lib/db";
import { anyFilter, FILE_BUCKETS, historyChoices, listHistory, readFilters } from "@/lib/history";
import { EmptyState } from "@/components/EmptyState";
import { Meta, MetaItem } from "@/components/Meta";
import { SearchBox } from "@/components/SearchBox";
import { Select } from "@/components/Select";
import { DateField } from "@/components/DateField";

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
      <div className="title-row list-head">
        <h1 className="title">History</h1>
      </div>
      {!bare && (
        <form className="hist-filters" data-testid="history-filters" key={JSON.stringify(f)}>
          <SearchBox value={q} placeholder="Search threads" label="Search threads" />
          <Select submits name="vault" defaultValue={vault} aria-label="Vault" options={[{ value: "", label: "All Vaults" }, ...vaults.map((v) => ({ value: v.id, label: v.name }))]} />
          <Select submits name="matter" defaultValue={f.matter} aria-label="Matter" options={[{ value: "", label: "All matters" }, ...matters.map((m) => ({ value: m.id, label: m.name }))]} />
          <Select submits name="files" defaultValue={f.files} aria-label="Number of files" options={Object.entries(FILE_BUCKETS).map(([k, b]) => ({ value: k, label: b.label }))} />
          <span className="date-range">
            <DateField submits name="from" defaultValue={f.from} placeholder="From" aria-label="From date" />
            <span className="muted">to</span>
            <DateField submits name="to" defaultValue={f.to} placeholder="To" aria-label="To date" />
          </span>
          {anyFilter(f) && (
            <Link className="btn ghost" href="/history">
              <X size={14} /> Clear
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
        <table className="dtable stack-rows">
          <thead>
            <tr>
              <th>Thread</th>
              <th>Filed under</th>
              <th>Inside</th>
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
                  <Meta className="tight">
                    {c.vault && (
                      <MetaItem icon={Archive} label="Vault">
                        {c.vault}
                      </MetaItem>
                    )}
                    {c.matter && (
                      <MetaItem icon={Briefcase} label="Matter">
                        {c.matter}
                      </MetaItem>
                    )}
                  </Meta>
                </td>
                <td>
                  <Meta className="tight">
                    {c.messages > 0 && (
                      <MetaItem icon={MessagesSquare} label="Messages">
                        {c.messages}
                      </MetaItem>
                    )}
                    {c.files > 0 && (
                      <MetaItem icon={Files} label="Files">
                        {c.files}
                      </MetaItem>
                    )}
                  </Meta>
                </td>
                <td className="dim">{c.updated_at.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {shared.length > 0 && (
        <>
          <h2 className="section-title">Shared with the firm</h2>
          <table className="dtable stack-rows">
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
                  <td>
                    {c.vault && (
                      <Meta className="tight">
                        <MetaItem icon={Archive} label="Vault">
                          {c.vault}
                        </MetaItem>
                      </Meta>
                    )}
                  </td>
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
