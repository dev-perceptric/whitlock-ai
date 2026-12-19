import { visibleVaultSql } from "@/lib/access";
import Link from "next/link";
import { Archive, Table2 } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";

export const metadata = { title: "Review tables · Whitlock" };

export default async function ReviewIndex() {
  const ctx = await requireOrgPage();
  const tables = await withOrg(ctx.org.id, async (db) =>
    (
      await db.query<{ id: string; name: string; vault_id: string; vault: string; columns: number; files: number; filled: number; created_at: Date }>(
        `SELECT t.id, t.name, t.vault_id, v.name AS vault, t.created_at,
                (SELECT count(*)::int FROM review_columns c WHERE c.table_id = t.id) AS columns,
                (SELECT count(*)::int FROM documents d WHERE d.vault_id = t.vault_id) AS files,
                (SELECT count(*)::int FROM review_cells rc JOIN review_columns c ON c.id = rc.column_id WHERE c.table_id = t.id) AS filled
           FROM review_tables t JOIN vaults v ON v.id = t.vault_id
          WHERE ${visibleVaultSql("v", "$1")}
          ORDER BY t.created_at DESC`,
        [ctx.user.id],
      )
    ).rows,
  );
  return (
    <div className="page">
      <div className="topbar" />
      <div className="title-row">
        <h1 className="title">Review tables</h1>
      </div>
      <p className="lede">Extract the same terms from every file in a Vault. Create a table from a Vault with New → New review table.</p>
      {tables.length === 0 ? (
        <div className="empty">
          <div className="em-title">No review tables yet</div>
          Open a <Link href="/vault">Vault</Link> and choose New → New review table.
        </div>
      ) : (
        <table className="dtable">
          <thead>
            <tr>
              <th>Name</th>
              <th>Vault</th>
              <th className="num">Columns</th>
              <th className="num">Files</th>
              <th className="num">Cells filled</th>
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
                <td className="num">{t.columns}</td>
                <td className="num">{t.files}</td>
                <td className="num">
                  {t.filled} / {t.columns * t.files}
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
