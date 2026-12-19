import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, withOrg } from "@/lib/db";
import { getDocumentPages, getVault } from "@/lib/vaults";

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Find the quote in the page text, ignoring differences in spaces and case. */
function highlight(text: string, quote: string) {
  const words = quote.trim().split(/\s+/).filter(Boolean).slice(0, 80);
  if (!words.length) return [text];
  const re = new RegExp(words.map(escapeRegex).join("\\s+"), "i");
  const m = re.exec(text);
  if (!m) return [text];
  return [text.slice(0, m.index), <mark key="m">{m[0]}</mark>, text.slice(m.index + m[0].length)];
}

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
    const d = await db.query<{ id: string; filename: string; page_count: number }>(
      "SELECT id, filename, page_count FROM documents WHERE id = $1 AND vault_id = $2",
      [docId, id],
    );
    if (!d.rows.length) return null;
    return { vault, doc: d.rows[0], pages: await getDocumentPages(db, docId) };
  });
  if (!data) notFound();
  const target = Number(sp.page);
  const quote = typeof sp.q === "string" ? sp.q.slice(0, 2000) : "";

  return (
    <div className="page">
      <div className="crumbs">
        <Link href="/vault">Vault</Link> / <Link href={`/vault/${data.vault.id}`}>{data.vault.name}</Link> /
      </div>
      <div className="page-head">
        <div>
          <h1>{data.doc.filename}</h1>
          <div className="sub">
            {data.pages.length} {data.pages.length === 1 ? "page" : "pages"} · extracted text
            {quote && target ? ` · showing quote on page ${target}` : ""}
          </div>
        </div>
        <a className="btn secondary" href={`/api/documents/${data.doc.id}/file`}>
          Download original
        </a>
      </div>
      {data.pages.map((text, i) => (
        <div className="doc-page" id={`page-${i + 1}`} key={i}>
          <div className="pno">Page {i + 1}</div>
          {text.trim() ? (quote && target === i + 1 ? highlight(text, quote) : text) : <span className="muted">(No text on this page)</span>}
        </div>
      ))}
    </div>
  );
}
