import { SaveToDms } from "@/components/SaveToDms";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookCheck, Cloud, Download, Eye, FileText, History, MessageSquare, MoreHorizontal, Paperclip, PenLine, Quote, ShieldCheck, UserRound } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, withOrg } from "@/lib/db";
import { getVault } from "@/lib/vaults";
import { Crumbs } from "@/components/Crumbs";
import { Meta, MetaItem } from "@/components/Meta";
import { AddToSpace } from "@/components/Spaces";
import { ToolMenu } from "@/components/ToolMenu";
import { docTypeColor } from "@/lib/doctype";
import { FileIcon } from "@/components/FileIcon";
import { Redline } from "@/components/Redline";
import { CitationCheck } from "@/components/CitationCheck";
import { outsideAllowed } from "@/lib/orgs";
import { vaultAccess } from "@/lib/access";
import { listVersions } from "@/lib/versions";
import { TrackedChanges } from "@/components/TrackedChanges";
import { formatDate } from "@/lib/client";
import { NewVersion } from "@/components/NewVersion";
import { PlaybookCheck, StatusPill } from "@/components/Playbooks";
import { CompareWithForm, MarkStandardForm } from "@/components/StandardForms";
import { MarketCompare } from "@/components/MarketCompare";
import { TranslateDocument } from "@/components/Translate";
import { FullReview } from "@/components/FullReview";
import { SaveClauseButton } from "@/components/ClauseLibrary";
import { ChecklistButton } from "@/components/Checklist";
import { checklistsFor } from "@/lib/checklist";
import { DocumentSetButton } from "@/components/DocumentSet";
import { setsFor } from "@/lib/document-set";
import { listForms } from "@/lib/standard-forms";
import { isAdmin } from "@/lib/roles";
import { latestReviews, listPlaybooks, RESULT_STATUSES } from "@/lib/playbooks";
import { Select } from "@/components/Select";
import { pageKind } from "@/lib/page-file";
import { FilePages } from "@/components/FilePages";

const SOURCE_LABEL: Record<string, string> = { google: "Google Drive", microsoft: "OneDrive or SharePoint", imanage: "iManage", netdocuments: "NetDocuments" };

const REL_LABEL = { attachment: "", parent: "Attached to", near: "Near copy of" } as const;

export default async function DocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; docId: string }>;
  searchParams: Promise<{ page?: string; q?: string; v?: string; edit?: string }>;
}) {
  const { id, docId } = await params;
  const sp = await searchParams;
  const ctx = await requireOrgPage();
  if (!isUuid(docId)) notFound();
  const data = await withOrg(ctx.org.id, async (db) => {
    const vault = await getVault(db, id);
    if (!vault) return null;
    const access = await vaultAccess(db, ctx.user.id, id);
    if (!access.see) return null;
    const d = await db.query<{
      id: string;
      filename: string;
      page_count: number;
      doc_type: string;
      size_bytes: number;
      source_provider: string | null;
      source_url: string | null;
      source_synced_at: Date | null;
      source_connection_id: string | null;
      source_label: string | null;
    }>(
      `SELECT id, filename, page_count, doc_type, size_bytes, source_provider, source_url, source_synced_at, source_connection_id, source_label
         FROM documents WHERE id = $1 AND vault_id = $2`,
      [docId, id],
    );
    if (!d.rows.length) return null;
    const dmsLink = await db.query<{ provider: string }>("SELECT l.provider FROM dms_links l JOIN vaults v ON v.id = l.vault_id AND v.matter_id = l.matter_id WHERE l.vault_id = $1 ORDER BY l.created_at LIMIT 1", [id]);
    const fromDms = d.rows[0].source_provider === "imanage" || d.rows[0].source_provider === "netdocuments";
    return {
      dmsTarget: fromDms ? d.rows[0].source_provider : (dmsLink.rows[0]?.provider ?? null),
      vault,
      access,
      doc: d.rows[0],
      versions: await listVersions(db, docId),
      playbooks: (await listPlaybooks(db)).map((p) => ({ id: p.id, name: p.name })),
      checks: await latestReviews(db, docId),
      forms: await listForms(db, ctx.user.id),
      checklists: await checklistsFor(db, docId),
      sets: await setsFor(db, docId),
      // An email's attachments, the email a file came attached to, and a near copy.
      related: (
        await db.query<{ id: string; filename: string; rel: "attachment" | "parent" | "near" }>(
          `SELECT a.id, a.filename, 'attachment' AS rel FROM documents a WHERE a.parent_id = $1
           UNION ALL SELECT p.id, p.filename, 'parent' FROM documents d JOIN documents p ON p.id = d.parent_id WHERE d.id = $1
           UNION ALL SELECT n.id, n.filename, 'near' FROM documents d JOIN documents n ON n.id = d.duplicate_of WHERE d.id = $1`,
          [docId],
        )
      ).rows,
    };
  });
  if (!data) notFound();
  // An older version is shown on its own, without the tools that work on the current file.
  const old = data.versions.find((v) => !v.current && String(v.version) === sp.v);
  const here = `/vault/${data.vault.id}/documents/${data.doc.id}`;
  const caseLaw = (await outsideAllowed(ctx.org.id)).caselaw;
  const target = Number(sp.page);
  const quote = typeof sp.q === "string" ? sp.q.slice(0, 2000) : "";
  // A Word file has no fixed pages: they depend on the program that opens it.
  const isWord = pageKind(old?.filename ?? data.doc.filename) === "word";
  const pageCount = old?.page_count ?? data.doc.page_count;
  const sourceName = data.doc.source_label ?? SOURCE_LABEL[data.doc.source_provider ?? ""] ?? "a connected account";
  const inOpenMatter = Boolean(data.vault.matter_id) && !data.access.closed;
  const fileTools = !old && (data.access.edit || inOpenMatter || isAdmin(ctx.role));

  return (
    <div className="doc-full">
      <div className="page" style={{ maxWidth: 980 }}>
        <div className="topbar wrap">
          <Crumbs
            path={[
              { href: "/vault", label: "Vaults" },
              { href: `/vault/${data.vault.id}`, label: data.vault.name },
            ]}
          />
          <span className="spacer" />
          <div className="row doc-tools">
            {!old && (
              <>
                <Link className="btn secondary" href={`/chat?vault=${data.vault.id}`} title="Ask about this Vault">
                  <MessageSquare size={15} /> Ask
                </Link>
                <ToolMenu label="Check" icon={<ShieldCheck size={15} />} testId="doc-check">
                  <FullReview documentId={data.doc.id} vaultId={data.vault.id} filename={data.doc.filename} canEdit={data.access.edit} playbooks={data.playbooks} />
                  <PlaybookCheck documentId={data.doc.id} vaultId={data.vault.id} filename={data.doc.filename} canEdit={data.access.edit} playbooks={data.playbooks} />
                  {caseLaw && <CitationCheck documentId={data.doc.id} />}
                  <CompareWithForm documentId={data.doc.id} forms={data.forms.filter((f) => f.document_id && f.document_id !== data.doc.id)} />
                  <MarketCompare documentId={data.doc.id} />
                </ToolMenu>
                <ToolMenu label="Draft" icon={<PenLine size={15} />} testId="doc-draft">
                  <Redline documentId={data.doc.id} vaultId={data.vault.id} filename={data.doc.filename} canEdit={data.access.edit} />
                  <TranslateDocument documentId={data.doc.id} filename={data.doc.filename} canEdit={data.access.edit && !data.access.closed} />
                  <ChecklistButton documentId={data.doc.id} vaultId={data.vault.id} existing={data.checklists} />
                  {data.access.edit && !data.access.closed && <DocumentSetButton documentId={data.doc.id} vaultId={data.vault.id} existing={data.sets} />}
                  <SaveClauseButton documentId={data.doc.id} />
                </ToolMenu>
              </>
            )}
            <a className="btn secondary" href={old ? `/api/documents/${data.doc.id}/versions/${old.version}/file` : `/api/documents/${data.doc.id}/file`}>
              <Download size={15} /> Download
            </a>
            {fileTools && (
              <ToolMenu iconOnly label="More" icon={<MoreHorizontal size={18} />} testId="doc-more">
                {data.access.edit && <NewVersion documentId={data.doc.id} filename={data.doc.filename} />}
                {data.access.edit && !data.access.closed && data.dmsTarget && <SaveToDms documentId={data.doc.id} provider={data.dmsTarget} />}
                {inOpenMatter && <AddToSpace matterId={data.vault.matter_id ?? ""} kind="document" id={data.doc.id} />}
                {isAdmin(ctx.role) && <MarkStandardForm documentId={data.doc.id} current={data.forms.find((f) => f.document_id === data.doc.id)?.contract_type ?? ""} />}
              </ToolMenu>
            )}
          </div>
        </div>
        <div className="row doc-title">
          <FileIcon name={data.doc.filename} />
          <h1 className="title">{old?.filename ?? data.doc.filename}</h1>
        </div>
        <Meta className="page-meta">
          <span className="pill">
            <span className="dot" style={{ background: docTypeColor(data.doc.doc_type) }} />
            {data.doc.doc_type || "Other"}
          </span>
          {!isWord && (
            <MetaItem icon={FileText} label="Length">
              {pageCount} {pageCount === 1 ? "page" : "pages"}
            </MetaItem>
          )}
          {data.versions.length === 1 && (
            <MetaItem icon={UserRound} label="Added by">
              {data.versions[0].author ?? "Former member"}, {formatDate(data.versions[0].created_at)}
            </MetaItem>
          )}
          {quote && target > 0 && !isWord && (
            <MetaItem icon={Quote} label="Quote">
              Quote on page {target}
            </MetaItem>
          )}
          {data.doc.source_provider && (
            <span className="meta-item" data-testid="doc-source" title="Where it came from">
              <Cloud size={14} aria-hidden />
              <span>
                {data.doc.source_url ? (
                  <a href={data.doc.source_url} target="_blank" rel="noreferrer">
                    From {sourceName}
                  </a>
                ) : (
                  <>From {sourceName}</>
                )}
                {data.doc.source_connection_id ? data.doc.source_synced_at && <>, synced {formatDate(data.doc.source_synced_at)}</> : ", no longer syncing"}
              </span>
            </span>
          )}
          {data.related.map((r) => (
            <Link key={`${r.rel}-${r.id}`} className="file-tag" data-testid={`doc-${r.rel}`} href={`/vault/${data.vault.id}/documents/${r.id}`}>
              <Paperclip size={12} /> {REL_LABEL[r.rel]} {r.filename}
            </Link>
          ))}
        </Meta>
        {old && (
          <div className="alert info" data-testid="old-version">
            This is version {old.version}, from {formatDate(old.created_at)}. <Link href={here}>Open the current version</Link>
          </div>
        )}
        {data.versions.length > 1 && (
          <div className="card" id="versions">
            <h2>
              <History size={18} /> Versions <span className="count">{data.versions.length}</span>
            </h2>
            <div className="ver-list">
              {data.versions.map((v) => (
                <div className="ver-row" key={v.version}>
                  <span className={`pill ${v.current ? "green" : ""}`}>v{v.version}</span>
                  <span className="grow">
                    <div className="ellipsis">
                      {v.filename}
                      {v.current && <span className="muted small"> · current</span>}
                    </div>
                    <div className="who">
                      {v.author ?? "Former member"} · {formatDate(v.created_at)}{pageKind(v.filename) !== "word" && ` · ${v.page_count} ${v.page_count === 1 ? "page" : "pages"}`}
                    </div>
                  </span>
                  {v.version !== (old?.version ?? data.versions[0].version) && (
                    <Link className="btn ghost sm" href={v.current ? here : `${here}?v=${v.version}`} aria-label={`Open version ${v.version}`}>
                      <Eye size={14} /> Open
                    </Link>
                  )}
                  <a className="icon-btn" href={`/api/documents/${data.doc.id}/versions/${v.version}/file`} aria-label={`Download version ${v.version}`} title="Download">
                    <Download size={15} />
                  </a>
                </div>
              ))}
            </div>
            <form className="compare-bar" action={`/vault/${data.vault.id}/documents/${data.doc.id}/compare`}>
              <span className="small muted">Compare</span>
              <Select name="from" defaultValue={String(data.versions[1].version)} aria-label="Older version" options={data.versions.map((v) => ({ value: String(v.version), label: `v${v.version}` }))} />
              <span className="small muted">with</span>
              <Select name="to" defaultValue={String(data.versions[0].version)} aria-label="Newer version" options={data.versions.map((v) => ({ value: String(v.version), label: `v${v.version}` }))} />
              <button className="btn secondary sm" type="submit">
                Show changes
              </button>
            </form>
          </div>
        )}
        {!old && pageKind(data.doc.filename) === "word" && <TrackedChanges key={`changes-${data.versions[0].version}`} documentId={data.doc.id} filename={data.doc.filename} canEdit={data.access.edit && !data.access.closed} />}
        {!old && data.checks.length > 0 && (
          <div className="card" id="playbook-checks" data-testid="pb-checks">
            <h2>
              <BookCheck size={18} /> Playbook checks
            </h2>
            {data.checks.map((c) => (
              <div className="pb-review-row" key={c.id}>
                <span className="grow">
                  <div>{c.playbook_id ? <Link href={`/library/playbooks/${c.playbook_id}`}>{c.playbook}</Link> : c.playbook}</div>
                  <div className="who">
                    {c.author ?? "Former member"} · {formatDate(c.created_at)}
                  </div>
                </span>
                {RESULT_STATUSES.filter((st) => c.results.some((r) => r.status === st)).map((st) => (
                  <span key={st} className="small">
                    <StatusPill status={st} /> {c.results.filter((r) => r.status === st).length}
                  </span>
                ))}
              </div>
            ))}
          </div>
        )}
        <FilePages
          key={`pages-${old?.version ?? "now"}`}
          documentId={data.doc.id}
          vaultId={data.vault.id}
          old={old?.version ?? null}
          current={old?.version ?? data.versions[0].version}
          startEditing={sp.edit === "1" && !old}
          src={old ? `/api/documents/${data.doc.id}/versions/${old.version}/file` : `/api/documents/${data.doc.id}/file`}
          filename={old?.filename ?? data.doc.filename}
          page={Number.isInteger(target) && target > 0 ? target : null}
          quote={quote}
        />
      </div>
    </div>
  );
}
