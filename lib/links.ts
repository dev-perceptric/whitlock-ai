// Links shared by server pages and browser components.

/** Open a document at the cited page, with the quote highlighted. */
export function sourceHref(vaultId: string, f: { document_id: string; page_no: number | null; quote: string }): string {
  const page = f.page_no ?? 1;
  const q = f.quote ? `&q=${encodeURIComponent(f.quote.slice(0, 500))}` : "";
  return `/vault/${vaultId}/documents/${f.document_id}?page=${page}${q}#page-${page}`;
}
