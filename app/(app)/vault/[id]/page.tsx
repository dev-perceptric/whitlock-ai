import { vaultAccess } from "@/lib/access";
import { EmptyState } from "@/components/EmptyState";
import { DdMemoButton } from "@/components/DdMemoButton";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, Table2, Users } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, withOrg } from "@/lib/db";
import { getVault } from "@/lib/vaults";
import { VaultActions } from "@/components/VaultActions";
import { FileUnderMatter } from "@/components/Matters";
import { FileTable } from "@/components/FileTable";
import { UploadQueue } from "@/components/UploadQueue";
import { ensureLibrary, listColumnSets } from "@/lib/library";
import { SampleBanner } from "@/components/Onboarding";
import { TrackContracts } from "@/components/ContractTracking";

function size(b: number) {
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`;
}

/** A data room can hold many thousands of files; the page lists the newest this many. */
const MAX_LISTED = 2000;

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
      duplicate_name: string | null;
      parent_name: string | null;
      attachments: number;
    }>(
      `SELECT d.id, d.filename, d.status, d.error, d.page_count, d.size_bytes, d.doc_type, d.created_at, d.version,
              dup.filename AS duplicate_name, par.filename AS parent_name,
              (SELECT count(*)::int FROM documents a WHERE a.parent_id = d.id) AS attachments
         FROM documents d
         LEFT JOIN documents dup ON dup.id = d.duplicate_of
         LEFT JOIN documents par ON par.id = d.parent_id
        WHERE d.vault_id = $1 AND ${folderId ? "d.folder_id = $2" : "d.folder_id IS NULL"}
        ORDER BY d.created_at DESC
        LIMIT ${MAX_LISTED}`,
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
    const tracking = (await db.query<{ tracks_contracts: boolean }>("SELECT tracks_contracts FROM vaults WHERE id = $1", [id])).rows[0]?.tracks_contracts ?? false;
    return { vault, access, folder, folders: folders.rows, docs: docs.rows, totals: totals.rows[0], tables: tables.rows, matter: matter.rows[0] ?? null, sample, sampleThread, tracking };
  });
  if (!data) notFound();
  const { vault, access, folder, folders, docs, totals, tables, matter, sample, sampleThread, tracking } = data;
  const iso = <T extends { created_at: Date }>(r: T) => ({ ...r, created_at: r.created_at.toISOString() });

  return (
    <div className="page">
      <div className="topbar wrap">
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
        {!folder && <TrackContracts vaultId={vault.id} on={tracking} canManage={access.manage} />}
        {access.edit && !folder && <DdMemoButton vaultId={vault.id} />}
        {!folder && (
          <Link href={`/vault/${vault.id}/facts`} className="btn secondary" data-testid="vault-facts">
            <Users size={15} /> Facts
          </Link>
        )}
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

      {access.edit && <UploadQueue vaultId={vault.id} folderId={folder?.id ?? null} />}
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
      {docs.length >= MAX_LISTED && (
        <p className="small muted">Showing the newest {MAX_LISTED.toLocaleString("en-US")} files here. Open a folder, or ask Whitlock, to reach the rest.</p>
      )}

      {!folder && (
        <>
          <div className="section-title">Review tables</div>
          <div className="section-sub">Ask the same questions of every file. Each answer shows its quote and page.</div>
          {tables.length === 0 ? (
            <EmptyState figure="table" title="No review tables yet">
              Use <b>New → New review table</b> to extract terms from every file at once.
            </EmptyState>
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
