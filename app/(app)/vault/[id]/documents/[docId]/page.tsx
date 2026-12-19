import { SaveToDms } from "@/components/SaveToDms";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, Download, MessageSquare } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, withOrg } from "@/lib/db";
import { findQuote } from "@/lib/highlight";
import { getDocumentPages, getVault } from "@/lib/vaults";
import { AddToSpace } from "@/components/Spaces";
import { docTypeColor } from "@/lib/doctype";
import { FileIcon } from "@/components/FileIcon";
import { Redline } from "@/components/Redline";
import { CitationCheck } from "@/components/CitationCheck";
import { outsideAllowed } from "@/lib/orgs";
import { vaultAccess } from "@/lib/access";
import { listVersions } from "@/lib/versions";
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
import { latestReviews, listPlaybooks, STATUSES } from "@/lib/playbooks";

const SOURCE_LABEL: Record<string, string> = { google: "Google Drive", microsoft: "OneDrive or SharePoint", imanage: "iManage", netdocuments: "NetDocuments" };

const REL_LABEL = { attachment: "Attachment:", parent: "Attached to", near: "Near copy of" } as const;

export default async function DocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; docId: string }>;
  searchParams: Promise<{ page?: string; q?: string }>;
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
    const dmsLink = await db.query<{ provider: string }>("SELECT provider FROM dms_links WHERE vault_id = $1 ORDER BY created_at LIMIT 1", [id]);
    const fromDms = d.rows[0].source_provider === "imanage" || d.rows[0].source_provider === "netdocuments";
    return {
      dmsTarget: fromDms ? d.rows[0].source_provider : (dmsLink.rows[0]?.provider ?? null),
      vault,
      access,
      doc: d.rows[0],
      pages: await getDocumentPages(db, docId),
      versions: await listVersions(db, docId),
      playbooks: (await listPlaybooks(db)).map((p) => ({ id: p.id, name: p.name })),
      checks: await latestReviews(db, docId),
      forms: await listForms(db),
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
  const caseLaw = (await outsideAllowed(ctx.org.id)).caselaw;
  const target = Number(sp.page);
  const quote = typeof sp.q === "string" ? sp.q.slice(0, 2000) : "";

  return (
    <div className="doc-full">
      <div className="page" style={{ maxWidth: 980 }}>
        <div className="topbar wrap">
          <div className="crumb">
            <Link href={`/vault/${data.vault.id}`} className="back" aria-label="Back">
              <ArrowLeft size={17} />
            </Link>
            <Link href="/vault">Vaults</Link>
            <ChevronRight size={14} />
            <Link href={`/vault/${data.vault.id}`}>{data.vault.name}</Link>
            <ChevronRight size={14} />
            <span className="here">{data.doc.filename}</span>
          </div>
          <span className="spacer" />
          <Link className="btn secondary" href={`/chat?vault=${data.vault.id}`}>
            <MessageSquare size={15} /> Ask about this Vault
          </Link>
          <Redline documentId={data.doc.id} vaultId={data.vault.id} filename={data.doc.filename} canEdit={data.access.edit} />
          {caseLaw && <CitationCheck documentId={data.doc.id} />}
          <FullReview documentId={data.doc.id} vaultId={data.vault.id} filename={data.doc.filename} canEdit={data.access.edit} playbooks={data.playbooks} />
          <PlaybookCheck documentId={data.doc.id} vaultId={data.vault.id} filename={data.doc.filename} canEdit={data.access.edit} playbooks={data.playbooks} />
          <SaveClauseButton documentId={data.doc.id} />
          <ChecklistButton documentId={data.doc.id} vaultId={data.vault.id} existing={data.checklists} />
          {data.access.edit && !data.access.closed && <DocumentSetButton documentId={data.doc.id} vaultId={data.vault.id} existing={data.sets} />}
          <MarketCompare documentId={data.doc.id} />
          <TranslateDocument documentId={data.doc.id} filename={data.doc.filename} canEdit={data.access.edit && !data.access.closed} />
          <CompareWithForm documentId={data.doc.id} forms={data.forms.filter((f) => f.document_id !== data.doc.id)} />
          {isAdmin(ctx.role) && <MarkStandardForm documentId={data.doc.id} current={data.forms.find((f) => f.document_id === data.doc.id)?.contract_type ?? ""} />}
          {data.access.edit && <NewVersion documentId={data.doc.id} filename={data.doc.filename} />}
          {data.access.edit && !data.access.closed && data.dmsTarget && <SaveToDms documentId={data.doc.id} provider={data.dmsTarget} />}
          {data.vault.matter_id && !data.access.closed && <AddToSpace matterId={data.vault.matter_id} kind="document" id={data.doc.id} />}
          <a className="btn secondary" href={`/api/documents/${data.doc.id}/file`}>
            <Download size={15} /> Download
          </a>
        </div>
        <div className="row" style={{ marginBottom: 8, flexWrap: "nowrap" }}>
          <FileIcon name={data.doc.filename} />
          <h1 className="title" style={{ fontSize: 30, overflowWrap: "anywhere" }}>
            {data.doc.filename}
          </h1>
        </div>
        <div className="row" style={{ marginBottom: 24 }}>
          <span className="pill">
            <span className="dot" style={{ background: docTypeColor(data.doc.doc_type) }} />
            {data.doc.doc_type || "Other"}
          </span>
          <span className="muted small">
            {data.pages.length} {data.pages.length === 1 ? "page" : "pages"} · extracted text
            {quote && target ? ` · quote highlighted on page ${target}` : ""}
          </span>
          {data.related.map((r) => (
            <Link key={`${r.rel}-${r.id}`} className="file-tag" data-testid={`doc-${r.rel}`} href={`/vault/${data.vault.id}/documents/${r.id}`}>
              {REL_LABEL[r.rel]} {r.filename}
            </Link>
          ))}
          {data.doc.source_provider && (
            <span className="muted small" data-testid="doc-source">
              ·{" "}
              {data.doc.source_url ? (
                <a href={data.doc.source_url} target="_blank" rel="noreferrer" className="link">
                  From {data.doc.source_label ?? SOURCE_LABEL[data.doc.source_provider] ?? "a connected account"}
                </a>
              ) : (
                <>From {data.doc.source_label ?? SOURCE_LABEL[data.doc.source_provider] ?? "a connected account"}</>
              )}
              {data.doc.source_connection_id
                ? data.doc.source_synced_at && <> · synced {formatDate(data.doc.source_synced_at)}</>
                : " · no longer syncing"}
            </span>
          )}
        </div>
        <div className="card" id="versions">
          <h2>
            Versions <span className="count muted small">{data.versions.length}</span>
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
                    {v.author ?? "Former member"} · {formatDate(v.created_at)} · {v.page_count} {v.page_count === 1 ? "page" : "pages"}
                  </div>
                </span>
                <a className="btn ghost sm" href={`/api/documents/${data.doc.id}/versions/${v.version}/file`} aria-label={`Download version ${v.version}`}>
                  <Download size={14} /> Download
                </a>
              </div>
            ))}
          </div>
          {data.versions.length > 1 && (
            <form className="compare-bar" action={`/vault/${data.vault.id}/documents/${data.doc.id}/compare`}>
              <span className="small muted">Compare</span>
              <select name="from" defaultValue={data.versions[1].version} aria-label="Older version">
                {data.versions.map((v) => (
                  <option key={v.version} value={v.version}>
                    v{v.version}
                  </option>
                ))}
              </select>
              <span className="small muted">with</span>
              <select name="to" defaultValue={data.versions[0].version} aria-label="Newer version">
                {data.versions.map((v) => (
                  <option key={v.version} value={v.version}>
                    v{v.version}
                  </option>
                ))}
              </select>
              <button className="btn secondary sm" type="submit">
                Show changes
              </button>
            </form>
          )}
        </div>
        {data.checks.length > 0 && (
          <div className="card" id="playbook-checks" data-testid="pb-checks">
            <h2>Playbook checks</h2>
            {data.checks.map((c) => (
              <div className="pb-review-row" key={c.id}>
                <span className="grow">
                  <div>{c.playbook_id ? <Link href={`/library/playbooks/${c.playbook_id}`}>{c.playbook}</Link> : c.playbook}</div>
                  <div className="who">
                    {c.author ?? "Former member"} · {formatDate(c.created_at)}
                  </div>
                </span>
                {STATUSES.filter((st) => c.results.some((r) => r.status === st)).map((st) => (
                  <span key={st} className="small">
                    <StatusPill status={st} /> {c.results.filter((r) => r.status === st).length}
                  </span>
                ))}
              </div>
            ))}
          </div>
        )}
        {data.pages.map((text, i) => {
          const hit = quote && target === i + 1 ? findQuote(text, quote) : null;
          return (
            <div className="doc-page" id={`page-${i + 1}`} key={i}>
              <div className="pno">Page {i + 1}</div>
              {!text.trim() ? (
                <span className="muted">(No text on this page)</span>
              ) : hit ? (
                <>
                  {text.slice(0, hit[0])}
                  <mark>{text.slice(hit[0], hit[1])}</mark>
                  {text.slice(hit[1])}
                </>
              ) : (
                text
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
