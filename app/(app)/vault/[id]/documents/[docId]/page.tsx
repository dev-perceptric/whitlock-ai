import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, Download, MessageSquare } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, withOrg } from "@/lib/db";
import { findQuote } from "@/lib/highlight";
import { getDocumentPages, getVault } from "@/lib/vaults";
import { docTypeColor } from "@/lib/doctype";
import { FileIcon } from "@/components/FileIcon";
import { Redline } from "@/components/Redline";
import { vaultAccess } from "@/lib/access";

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
    const d = await db.query<{ id: string; filename: string; page_count: number; doc_type: string; size_bytes: number }>(
      "SELECT id, filename, page_count, doc_type, size_bytes FROM documents WHERE id = $1 AND vault_id = $2",
      [docId, id],
    );
    if (!d.rows.length) return null;
    return { vault, access, doc: d.rows[0], pages: await getDocumentPages(db, docId) };
  });
  if (!data) notFound();
  const target = Number(sp.page);
  const quote = typeof sp.q === "string" ? sp.q.slice(0, 2000) : "";

  return (
    <div className="doc-full">
      <div className="page" style={{ maxWidth: 980 }}>
        <div className="topbar">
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
        </div>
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
