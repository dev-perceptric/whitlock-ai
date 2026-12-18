import Link from "next/link";
import { notFound } from "next/navigation";
import { isAdmin, requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { formatDate } from "@/lib/client";
import { getVault } from "@/lib/vaults";
import { Uploader } from "@/components/Uploader";
import { StartChat } from "@/components/StartChat";
import { DeleteButton, QuickForm } from "@/components/forms";

export default async function VaultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrgPage();
  const data = await withOrg(ctx.org.id, async (db) => {
    const vault = await getVault(db, id);
    if (!vault) return null;
    const docs = await db.query<{
      id: string;
      filename: string;
      status: string;
      error: string | null;
      page_count: number;
      size_bytes: number;
      created_at: Date;
    }>(
      "SELECT id, filename, status, error, page_count, size_bytes, created_at FROM documents WHERE vault_id = $1 ORDER BY created_at DESC",
      [id],
    );
    const tables = await db.query<{ id: string; name: string; columns: number }>(
      `SELECT t.id, t.name, count(c.id)::int AS columns
         FROM review_tables t LEFT JOIN review_columns c ON c.table_id = t.id
        WHERE t.vault_id = $1 GROUP BY t.id ORDER BY t.created_at DESC`,
      [id],
    );
    return { vault, docs: docs.rows, tables: tables.rows };
  });
  if (!data) notFound();
  const { vault, docs, tables } = data;

  return (
    <div className="page">
      <div className="crumbs">
        <Link href="/vault">Vault</Link> /
      </div>
      <div className="page-head">
        <div>
          <h1>{vault.name}</h1>
          {vault.description && <div className="sub">{vault.description}</div>}
        </div>
        {isAdmin(ctx.role) && (
          <DeleteButton url={`/api/vaults/${vault.id}`} confirmText={`Delete "${vault.name}" and all its files? This cannot be undone.`} redirectTo="/vault" label="Delete Vault" />
        )}
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 12 }}>Ask this Vault</h2>
        <StartChat vaultId={vault.id} placeholder="Ask a question about the files in this Vault..." />
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 12 }}>Files</h2>
        <Uploader vaultId={vault.id} />
        {docs.length > 0 && (
          <div className="list" style={{ marginTop: 14 }}>
            {docs.map((d) => (
              <div className="list-item" key={d.id}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  {d.status === "ready" ? (
                    <Link href={`/vault/${vault.id}/documents/${d.id}`} className="title">
                      {d.filename}
                    </Link>
                  ) : (
                    <span className="title">{d.filename}</span>
                  )}
                  <div className="muted small">
                    {d.page_count ? `${d.page_count} ${d.page_count === 1 ? "page" : "pages"} · ` : ""}
                    {(d.size_bytes / 1024).toFixed(0)} KB · {formatDate(d.created_at)}
                  </div>
                  {d.error && <div className="small" style={{ color: d.status === "failed" ? "var(--danger)" : "#6d5410" }}>{d.error}</div>}
                </div>
                <span className={`badge ${d.status === "ready" ? "green" : d.status === "failed" ? "red" : "amber"}`}>{d.status}</span>
                <a className="btn secondary sm" href={`/api/documents/${d.id}/file`}>
                  Download
                </a>
                <DeleteButton url={`/api/documents/${d.id}`} confirmText={`Delete "${d.filename}"?`} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 4 }}>Review tables</h2>
        <p className="muted small">Ask the same questions of every file. Each answer shows its quote and page.</p>
        <QuickForm
          action={`/api/vaults/${vault.id}/review-tables`}
          inline
          submitLabel="New table"
          redirectTo={`/vault/${vault.id}/review/{id}`}
          fields={[{ name: "name", label: "Table name", placeholder: "e.g. Contract key terms", required: true }]}
        />
        {tables.length > 0 && (
          <div className="list" style={{ marginTop: 14 }}>
            {tables.map((t) => (
              <div className="list-item" key={t.id}>
                <Link href={`/vault/${vault.id}/review/${t.id}`} className="title" style={{ flex: 1 }}>
                  {t.name}
                </Link>
                <span className="badge">{t.columns} {t.columns === 1 ? "column" : "columns"}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
