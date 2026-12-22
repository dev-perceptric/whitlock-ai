import { vaultAccess } from "@/lib/access";
import { EmptyState } from "@/components/EmptyState";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Briefcase, Building2, Clock, FolderOpen, HardDrive, Lock, Table2, UsersRound } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, withOrg } from "@/lib/db";
import { getVault, vaultCounts } from "@/lib/vaults";
import { Crumbs } from "@/components/Crumbs";
import { Meta, MetaItem } from "@/components/Meta";
import { NewTableButton, VaultActions } from "@/components/VaultActions";
import { VaultTabs } from "@/components/VaultTabs";
import { FileTable } from "@/components/FileTable";
import { UploadQueue } from "@/components/UploadQueue";
import { ensureLibrary, listColumnSets } from "@/lib/library";
import { SampleBanner } from "@/components/Onboarding";

function size(b: number) {
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`;
}

/** A data room can hold many thousands of files; the page lists the newest this many. */
const MAX_LISTED = 2000;
const SHORT_DATE: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
const WHO_SEES = {
  private: { icon: Lock, text: "Private" },
  matter: { icon: UsersRound, text: "Matter team" },
  firm: { icon: Building2, text: "Everyone in the firm" },
};

export default async function VaultPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ folder?: string; view?: string }> }) {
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
    const totals = await db.query<{ bytes: string; last: Date | null }>(
      "SELECT COALESCE(sum(size_bytes), 0) AS bytes, max(created_at) AS last FROM documents WHERE vault_id = $1",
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
    const { sample, visibility } = (await db.query<{ sample: boolean; visibility: keyof typeof WHO_SEES }>("SELECT sample, visibility FROM vaults WHERE id = $1", [id])).rows[0];
    const sampleThread = sample ? (await db.query<{ id: string }>("SELECT id FROM chats WHERE sample AND vault_id = $1 LIMIT 1", [id])).rows[0]?.id ?? null : null;
    return { vault, access, folder, folders: folders.rows, docs: docs.rows, totals: totals.rows[0], tables: tables.rows, matter: matter.rows[0] ?? null, sample, sampleThread, visibility, counts: await vaultCounts(db, id) };
  });
  if (!data) notFound();
  const { vault, access, folder, folders, docs, totals, tables, matter, sample, sampleThread, visibility, counts } = data;
  const iso = <T extends { created_at: Date }>(r: T) => ({ ...r, created_at: r.created_at.toISOString() });
  const showTables = sp.view === "tables" && !folder;
  const sees = WHO_SEES[visibility] ?? WHO_SEES.firm;

  return (
    <div className="page">
      <div className="topbar wrap">
        <Crumbs path={[{ href: "/vault", label: "Vaults" }, ...(folder ? [{ href: `/vault/${vault.id}`, label: vault.name }] : [])]} />
        <span className="spacer" />
        <VaultActions vaultId={vault.id} vaultName={vault.name} folderId={folder?.id ?? null} canEdit={access.edit} canManage={access.manage} matter={matter} tracking={counts.tracked} sets={sets} />
      </div>

      <div className="title-row">
        <h1 className="title">{folder ? folder.name : vault.name}</h1>
      </div>
      {vault.description && !folder && !sample && <p className="lede vault-about">{vault.description}</p>}
      <Meta className="page-meta">
        {folder ? (
          <MetaItem icon={FolderOpen} label="Folder">
            {docs.length} {docs.length === 1 ? "file" : "files"}
          </MetaItem>
        ) : (
          <>
            {matter && (
              <MetaItem icon={Briefcase} label="Matter">
                <Link href={`/matters/${matter.id}`} data-testid="vault-matter">
                  {matter.name}
                </Link>
                {matter.status === "closed" && " (closed, read-only)"}
              </MetaItem>
            )}
            <MetaItem icon={sees.icon} label="Who can see it">
              {sees.text}
            </MetaItem>
            {counts.files > 0 && (
              <MetaItem icon={HardDrive} label="Size">
                {size(Number(totals.bytes))}
              </MetaItem>
            )}
            {totals.last && (
              <MetaItem icon={Clock} label="Last upload">
                {new Date(totals.last).toLocaleDateString("en-US", SHORT_DATE)}
              </MetaItem>
            )}
          </>
        )}
      </Meta>
      {sample && !folder && (
        <SampleBanner tableHref={tables[0] ? `/vault/${vault.id}/review/${tables[0].id}` : null} threadHref={sampleThread ? `/chat/${sampleThread}` : null} />
      )}

      {access.edit && <UploadQueue vaultId={vault.id} folderId={folder?.id ?? null} />}
      {!folder && <VaultTabs vaultId={vault.id} on={showTables ? "tables" : "files"} counts={counts} />}
      {!showTables && (
        <>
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
        </>
      )}
      {showTables && tables.length === 0 && (
        <EmptyState figure="table" title="No review tables yet" action={access.edit && <NewTableButton vaultId={vault.id} sets={sets} />}>
          Ask the same questions of every file. Each answer shows its quote and page.
        </EmptyState>
      )}
      {showTables && tables.length > 0 && (
        <table className="dtable">
          <thead>
            <tr>
              <th>Name</th>
              <th className="num">Columns</th>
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
                <td className="dim">{t.created_at.toLocaleDateString("en-US", { ...SHORT_DATE, year: "numeric" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
