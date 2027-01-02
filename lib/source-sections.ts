import "server-only";
import type { Source } from "./ai";
import { withOrg } from "./db";
import { findQuote } from "./highlight";
import { sectionAt } from "./sections";

const WORD_ENDING = ".docx";

/** Note the section each cited passage of a Word file is in. Word files have no fixed pages, so a section is what a person can look up. */
export async function withSections(orgId: string, sources: Source[]): Promise<Source[]> {
  const wanted = (s: Source) => Boolean(s.documentId) && !s.url && !s.section && s.filename.toLowerCase().endsWith(WORD_ENDING) && !(s.whole && !s.quote);
  const ids = Array.from(new Set(sources.filter(wanted).map((s) => s.documentId)));
  if (!ids.length) return sources;
  const rows = await withOrg(orgId, (db) => db.query<{ document_id: string; text: string }>("SELECT document_id, text FROM document_pages WHERE document_id = ANY($1::uuid[]) ORDER BY document_id, page_no", [ids]));
  const files = Map.groupBy(rows.rows, (r) => r.document_id);
  return sources.map((s) => {
    const pages = wanted(s) ? files.get(s.documentId)?.map((r) => r.text) : undefined;
    const at = pages && findQuote(pages[s.page - 1] ?? "", s.quote || s.text);
    const section = pages && at ? sectionAt(pages, s.page, at[0]) : "";
    return section ? { ...s, section } : s;
  });
}
