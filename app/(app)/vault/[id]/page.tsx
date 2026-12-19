import { vaultAccess } from "@/lib/access";
import { DdMemoButton } from "@/components/DdMemoButton";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, Table2 } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, withOrg } from "@/lib/db";
import { getVault } from "@/lib/vaults";
import { VaultActions } from "@/components/VaultActions";
import { FileUnderMatter } from "@/components/Matters";
import { FileTable } from "@/components/FileTable";
import { ensureLibrary, listColumnSets } from "@/lib/library";
import { SampleBanner } from "@/components/Onboarding";

function size(b: number) {
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`;
}

export default async function VaultPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ folder?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await requireOrgPage();
  const folderId = isUuid(sp.folder) ? sp.folder : null;
  await ensureLibrary(ctx.org.id);
  const sets = (await withOrg(ctx.org.id, listColumnSets)).map((x) => ({ id: x.id, name: x.name, count: x.columns.length }));
  const data = await withOrg(ctx.org.id, async (db) => {
    const vault = await getVault(db, id);
    if (!vault) return null;
    const access = await vaultAccess(db, ctx.user.id, id);
    if (!access.see) return null;
    const folder = folderId
      ? (await db.query<{ id: string; name: string }>("SELECT id, name FROM folders WHERE id = $1 AND vault_id = $2", [folderId, id])).rows[0] ?? null
      : null;
    if (folderId && !folder) return null;
    const folders = await db.query<{ id: string; name: string; files: number; created_at: Date }>(
      `SELECT f.id, f.name, f.created_at, count(d.id)::int AS files
         FROM folders f LEFT JOIN documents d ON d.folder_id = f.id
        WHERE f.vault_id = $1 GROUP BY f.id ORDER BY f.name`,
      [id],
    );
    const docs = await db.query<{
      id: string;
      filename: string;
      status: string;
      error: string | null;
      page_count: number;
      size_bytes: number;
      doc_type: string;
      created_at: Date;
      version: number;
    }>(
      `SELECT id, filename, status, error, page_count, size_bytes, doc_type, created_at, version FROM documents
        WHERE vault_id = $1 AND ${folderId ? "folder_id = $2" : "folder_id IS NULL"} ORDER BY created_at DESC`,
      folderId ? [id, folderId] : [id],
    );
    const totals = await db.query<{ n: number; bytes: string; last: Date | null }>(
      "SELECT count(*)::int AS n, COALESCE(sum(size_bytes), 0) AS bytes, max(created_at) AS last FROM documents WHERE vault_id = $1",
      [id],
    );
    const tables = await db.query<{ id: string; name: string; columns: number; created_at: Date }>(
      `SELECT t.id, t.name, t.created_at, count(c.id)::int AS columns
         FROM review_tables t LEFT JOIN review_columns c ON c.table_id = t.id
        WHERE t.vault_id = $1 GROUP BY t.id ORDER BY t.created_at DESC`,
      [id],
    );
    const matter = await db.query<{ id: string; name: string; status: string }>(
      "SELECT m.id, m.name, m.status FROM vaults v JOIN matters m ON m.id = v.matter_id WHERE v.id = $1",
      [id],
    );
    const sample = (await db.query<{ sample: boolean }>("SELECT sample FROM vaults WHERE id = $1", [id])).rows[0]?.sample ?? false;
    const sampleThread = sample ? (await db.query<{ id: string }>("SELECT id FROM chats WHERE sample AND vault_id = $1 LIMIT 1", [id])).rows[0]?.id ?? null : null;
    return { vault, access, folder, folders: folders.rows, docs: docs.rows, totals: totals.rows[0], tables: tables.rows, matter: matter.rows[0] ?? null, sample, sampleThread };
  });
  if (!data) notFound();
  const { vault, access, folder, folders, docs, totals, tables, matter, sample, sampleThread } = data;
  const iso = <T extends { created_at: Date }>(r: T) => ({ ...r, created_at: r.created_at.toISOString() });

  return (
    <div className="page">
      <div className="topbar">
        <div className="crumb">
          <Link href={folder ? `/vault/${vault.id}` : "/vault"} className="back" aria-label="Back">
            <ArrowLeft size={17} />
          </Link>
          <Link href="/vault">Vaults</Link>
          <ChevronRight size={14} />
          {folder ? (
            <>
              <Link href={`/vault/${vault.id}`}>{vault.name}</Link>
              <ChevronRight size={14} />
              <span className="here">{folder.name}</span>
            </>
          ) : (
            <span className="here">{vault.name}</span>
          )}
        </div>
        <span className="spacer" />
        {access.manage && !folder && <FileUnderMatter vaultId={vault.id} matter={matter} />}
        {access.edit && !folder && <DdMemoButton vaultId={vault.id} />}
        <VaultActions vaultId={vault.id} vaultName={vault.name} folderId={folder?.id ?? null} canEdit={access.edit} canManage={access.manage} sets={sets} />
      </div>

      {sample && !folder && (
        <SampleBanner tableHref={tables[0] ? `/vault/${vault.id}/review/${tables[0].id}` : null} threadHref={sampleThread ? `/chat/${sampleThread}` : null} />
      )}
      <div className="title-row">
        <h1 className="title">{folder ? folder.name : vault.name}</h1>
        <span className="title-meta">
          {totals.n} {totals.n === 1 ? "file" : "files"} · {size(Number(totals.bytes))}
          {matter && (
            <>
              {" · "}
              <Link href={`/matters/${matter.id}`} data-testid="vault-matter">
                {matter.name}
              </Link>
              {matter.status === "closed" && " (closed, read-only)"}
            </>
          )}
        </span>
      </div>
      {vault.description && !folder && <p className="lede" style={{ marginBottom: 0 }}>{vault.description}</p>}

      <div className="section-title">Files</div>
      <div className="section-sub">{totals.last ? `Last upload ${new Date(totals.last).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : "Drop files anywhere on this list to upload."}</div>
      <FileTable
        readOnly={!access.edit}
        vaultId={vault.id}
        folders={folder ? [] : folders.map(iso)}
        docs={docs.map(iso)}
        allFolders={folders.map((f) => ({ id: f.id, name: f.name }))}
        inFolder={!!folder}
      />

      {!folder && (
        <>
          <div className="section-title">Review tables</div>
          <div className="section-sub">Ask the same questions of every file. Each answer shows its quote and page.</div>
          {tables.length === 0 ? (
            <div className="empty">
              <div className="em-title">No review tables yet</div>
              Use <b>New → New review table</b> to extract terms from every file at once.
            </div>
          ) : (
            <table className="dtable">
              <thead>
                <tr>
                  <th>Name</th>
                  <th className="num">Columns</th>
                  <th className="num">Rows</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {tables.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link href={`/vault/${vault.id}/review/${t.id}`} className="name">
                        <Table2 size={16} style={{ color: "var(--muted)" }} />
                        <span>{t.name}</span>
                      </Link>
                    </td>
                    <td className="num">{t.columns}</td>
                    <td className="num">{totals.n}</td>
                    <td className="dim">{t.created_at.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}
