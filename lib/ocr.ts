import "server-only";
import { withOrg } from "./db";
import { aiMode, checkStop, claude, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { guardUsage, trackUsage } from "./usage";
import { chunkPages } from "./parse";
import { getFile } from "./storage";
import { audit } from "./audit";
import { guessDocType } from "./doctype";
import { JobError } from "./jobs";
import { readIfTracked } from "./contract-terms";

// Scanned PDFs have pictures of pages and almost no text. Claude reads the page
// images and writes out the text, a few pages per call, so long files fit.

const MIN_CHARS_PER_PAGE = 40;
const PAGES_PER_CALL = 10;
const OCR_MAX_TOKENS = 32_000;
const PDF_MIME = "application/pdf";

/** True when a PDF has so little text that it is probably scanned. */
export function needsOcr(mime: string, pages: string[]): boolean {
  if (mime !== PDF_MIME || pages.length === 0) return false;
  const chars = pages.reduce((n, p) => n + p.trim().length, 0);
  return chars / pages.length < MIN_CHARS_PER_PAGE;
}

/** OCR only runs with real AI. */
export function canOcr(): boolean {
  return aiMode() === "claude";
}

/**
 * Split OCR output into pages. Each page starts with a line like "=== Page 3 ===".
 * Pages that are missing come back empty, so page numbers stay right.
 */
export function splitOcrPages(text: string, first: number, last: number): string[] {
  // Accepts: a page marker line, as in "=== Page 3 ===". Rejects: other lines, as in "Page 3 of 9".
  // https://regex101.com/?regex=%5E%3D%3D%3D%20Page%20(%5Cd%2B)%20%3D%3D%3D%5Cs*%24&flags=gm&testString=%3D%3D%3D%20Page%203%20%3D%3D%3D
  const marker = /^=== Page (\d+) ===\s*$/gm;
  const marks = Array.from(text.matchAll(marker), (m) => ({ page: Number(m[1]), start: (m.index ?? 0) + m[0].length, at: m.index ?? 0 }));
  const byPage = new Map(
    marks.map((m, i) => [m.page, text.slice(m.start, marks[i + 1]?.at ?? text.length).trim()] as const),
  );
  return Array.from({ length: last - first + 1 }, (_, i) => byPage.get(first + i) ?? "");
}

async function readBatch(data: string, first: number, last: number): Promise<string[]> {
  if (!canOcr()) return Array.from({ length: last - first + 1 }, () => "");
  try {
    await guardUsage();
    const stream = claude().beta.messages.stream({
      model: MODEL,
      max_tokens: OCR_MAX_TOKENS,
      output_config: { effort: "low" },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system:
        "You transcribe scanned legal documents. Copy the text exactly as it appears, in reading order. " +
        "Keep headings, numbering and paragraph breaks. Write tables as plain lines. Do not summarize, fix or add anything. " +
        "If a word cannot be read, write [illegible].",
      messages: [
        {
          role: "user",
          content: [
            { type: "document", source: { type: "base64", media_type: PDF_MIME, data }, cache_control: { type: "ephemeral" } },
            {
              type: "text",
              text: `Transcribe pages ${first} to ${last} of this PDF. Start each page with a line "=== Page N ===" (N is the page number), then its text. Write nothing else.`,
            },
          ],
        },
      ],
    });
    const res = await stream.finalMessage();
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    return splitOcrPages(text, first, last);
  } catch (err) {
    friendly(err);
  }
}

/** Read every page of a scanned PDF. Returns one string per page. */
export async function ocrPdf(file: Buffer, pageCount: number): Promise<string[]> {
  const data = file.toString("base64");
  const starts = Array.from({ length: Math.ceil(pageCount / PAGES_PER_CALL) }, (_, i) => i * PAGES_PER_CALL + 1);
  // One batch at a time: the PDF is cached after the first call, which makes the rest cheaper.
  return starts.reduce<Promise<string[]>>(async (prev, first) => {
    const done = await prev;
    const last = Math.min(first + PAGES_PER_CALL - 1, pageCount);
    return [...done, ...(await readBatch(data, first, last))];
  }, Promise.resolve([]));
}

// Postgres text cannot hold NUL characters.
// Accepts: the NUL character, as in "a\u0000b". Rejects: any other character, as in "ab".
// https://regex101.com/?regex=%5Cu0000&flags=g&testString=a%00b
const NUL_RE = /\u0000/g;

/** Job: OCR one uploaded document and save its pages and search chunks. */
export async function ocrDocument(orgId: string, userId: string | null, documentId: string): Promise<void> {
  const doc = await withOrg(orgId, async (db) => {
    const r = await db.query<{ vault_id: string; filename: string; storage_key: string; page_count: number; status: string }>(
      "SELECT vault_id, filename, storage_key, page_count, status FROM documents WHERE id = $1",
      [documentId],
    );
    return r.rows[0] ?? null;
  });
  if (!doc) return;
  const file = await getFile(doc.storage_key);
  const pages = (await ocrPdf(file, doc.page_count)).map((p) => p.replace(NUL_RE, ""));
  const chunks = chunkPages(pages);
  const charCount = pages.reduce((n, p) => n + p.length, 0);
  if (charCount === 0) throw new JobError("No text could be read from the scanned pages.");
  await withOrg(orgId, async (db) => {
    await db.query("DELETE FROM document_pages WHERE document_id = $1", [documentId]);
    await db.query("DELETE FROM chunks WHERE document_id = $1", [documentId]);
    await db.query(
      `INSERT INTO document_pages (org_id, document_id, page_no, text)
       SELECT $1, $2, p.page_no, p.text FROM unnest($3::int[], $4::text[]) AS p(page_no, text)`,
      [orgId, documentId, pages.map((_, i) => i + 1), pages],
    );
    await db.query(
      `INSERT INTO chunks (org_id, vault_id, document_id, page_no, seq, text)
       SELECT $1, $2, $3, c.page_no, c.seq, c.text FROM unnest($4::int[], $5::int[], $6::text[]) AS c(page_no, seq, text)`,
      [orgId, doc.vault_id, documentId, chunks.map((c) => c.page_no), chunks.map((c) => c.seq), chunks.map((c) => c.text)],
    );
    await db.query(
      "UPDATE documents SET status = 'ready', char_count = $2, error = $3, doc_type = $4 WHERE id = $1",
      [documentId, charCount, "Text read from scanned pages (OCR). Check quotes against the original.", guessDocType(doc.filename, pages[0] ?? "")],
    );
    await audit(db, orgId, userId, "document.ocr", doc.filename, { documentId, pages: pages.length });
    await readIfTracked(db, orgId, documentId);
  });
}

/** Job failed for good: the file is still usable, just without text. */
export async function ocrFailed(orgId: string, documentId: string, message: string): Promise<void> {
  await withOrg(orgId, (db) =>
    db.query("UPDATE documents SET status = 'ready', error = $2 WHERE id = $1 AND status = 'processing'", [documentId, `OCR failed: ${message}`]),
  );
}
