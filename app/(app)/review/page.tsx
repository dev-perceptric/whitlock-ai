import { visibleVaultSql } from "@/lib/access";
import Link from "next/link";
import { Archive, AtSign, Columns3, Files, Table2, UserRound } from "lucide-react";
import { assignedTables } from "@/lib/review-team";
import { listNotifications, REVIEW_KINDS } from "@/lib/notifications";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { EmptyState } from "@/components/EmptyState";
import { Meta, MetaItem } from "@/components/Meta";

export const metadata = { title: "Review tables · Whitlock" };

const WHOLE = 100;

/** How much of a table has an answer. */
function Filled({ done, all }: { done: number; all: number }) {
  const part = all ? Math.min(WHOLE, Math.round((done / all) * WHOLE)) : 0;
  return (
    <span className="bar-line" title={`${done} of ${all} cells`}>
      <span className="meter">
        <span style={{ width: `${part}%` }} />
      </span>
      <span className="small dim">{part}%</span>
    </span>
  );
}

export default async function ReviewIndex() {
  const ctx = await requireOrgPage();
  const tables = await withOrg(ctx.org.id, async (db) =>
    (
      await db.query<{ id: string; name: string; vault_id: string; vault: string; columns: number; files: number; filled: number; created_at: Date }>(
        `SELECT t.id, t.name, t.vault_id, v.name AS vault, t.created_at,
                (SELECT count(*)::int FROM review_columns c WHERE c.table_id = t.id) AS columns,
                (SELECT count(*)::int FROM documents d WHERE d.vault_id = t.vault_id) AS files,
                (SELECT count(*)::int FROM review_cells rc JOIN review_columns c ON c.id = rc.column_id WHERE c.table_id = t.id AND (rc.manual OR (rc.status = 'done' AND NOT rc.stale))) AS filled
           FROM review_tables t JOIN vaults v ON v.id = t.vault_id
          WHERE ${visibleVaultSql("v", "$1")}
          ORDER BY t.created_at DESC`,
        [ctx.user.id],
      )
    ).rows,
  );
  const forYou = await withOrg(ctx.org.id, async (db) => ({
    assigned: await assignedTables(db, ctx.user.id),
    notes: (await listNotifications(db, ctx.user.id)).filter((n) => !n.read_at && REVIEW_KINDS.includes(n.kind)),
  }));
  return (
    <div className="page">
      <div className="title-row list-head">
        <h1 className="title">Review tables</h1>
      </div>
      {tables.length > 0 && <p className="lede">To add one, open a Vault and choose New, then New review table.</p>}
      {(forYou.assigned.length > 0 || forYou.notes.length > 0) && (
        <div className="for-you" data-testid="for-you">
          {forYou.notes.map((n) => (
            <Link key={n.id} href={n.link} className="fy-row unread" data-testid="for-you-note">
              {n.kind === "mention" ? <AtSign size={15} /> : <UserRound size={15} />}
              <span className="ellipsis" style={{ flex: 1 }}>
                <b>{n.title}</b>
                {n.kind === "mention" && <span className="muted"> · {n.body}</span>}
              </span>
            </Link>
          ))}
          {forYou.assigned.map((t) => (
            <Link key={t.id} href={`/vault/${t.vault_id}/review/${t.id}`} className="fy-row" data-testid="for-you-assigned">
              <Table2 size={15} />
              <span style={{ flex: 1 }}>
                {t.open} {t.open === 1 ? "row" : "rows"} assigned to you in <b>{t.name}</b>
              </span>
            </Link>
          ))}
        </div>
      )}
      {tables.length === 0 ? (
        <EmptyState figure="table" title="No review tables yet" action={<Link className="btn" href="/vault">Go to Vaults</Link>}>
          Pull the same terms from every file in a Vault. Open one and choose New, then New review table.
        </EmptyState>
      ) : (
        <table className="dtable stack-rows">
          <thead>
            <tr>
              <th>Name</th>
              <th>Vault</th>
              <th>Size</th>
              <th>Filled in</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {tables.map((t) => (
              <tr key={t.id}>
                <td>
                  <Link href={`/vault/${t.vault_id}/review/${t.id}`} className="name">
                    <Table2 size={16} style={{ color: "var(--muted)" }} />
                    <span>{t.name}</span>
                  </Link>
                </td>
                <td>
                  <Link href={`/vault/${t.vault_id}`} className="name dim">
                    <Archive size={14} />
                    <span>{t.vault}</span>
                  </Link>
                </td>
                <td>
                  <Meta className="tight">
                    <MetaItem icon={Columns3} label="Columns">
                      {t.columns}
                    </MetaItem>
                    <MetaItem icon={Files} label="Files">
                      {t.files}
                    </MetaItem>
                  </Meta>
                </td>
                <td>
                  <Filled done={t.filled} all={t.columns * t.files} />
                </td>
                <td className="dim">{t.created_at.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
