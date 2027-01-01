import "server-only";
import { withOrg } from "./db";
import { aiMode, checkStop, claude, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { guardUsage, trackUsage } from "./usage";
import { chunkPages, slicePdf } from "./parse";
import { embeddingsOn } from "./embed";
import { getFile } from "./storage";
import { audit } from "./audit";
import { guessDocType } from "./doctype";
import { enqueue, JobError } from "./jobs";
import { readIfTracked } from "./contract-terms";

// Scanned pages in a PDF are pictures with almost no text. Claude reads those pages and writes
// out the text. A few pages are cut out of the file for each call, so long files fit.

const MIN_CHARS_PER_PAGE = 40;
const PAGES_PER_CALL = 10;
const OCR_MAX_TOKENS = 32_000;
const PDF_MIME = "application/pdf";
/** The AI service takes requests of up to 32 MB, and a file grows by a third on the way there. */
const MAX_SEND_BYTES = 22_000_000;
const MAX_LISTED = 12;

/** The pages (counted from 1) of a PDF with so little text that they are probably scans. */
export function scannedPages(mime: string, pages: string[]): number[] {
  if (mime !== PDF_MIME) return [];
  return pages.flatMap((p, i) => (p.trim().length < MIN_CHARS_PER_PAGE ? [i + 1] : []));
}

/** True when any page of a PDF is probably a scan. */
export const needsOcr = (mime: string, pages: string[]): boolean => scannedPages(mime, pages).length > 0;

/** "page 4", or "pages 2-4, 7 and 9". */
export function pageList(pages: number[]): string {
  const runs = pages.reduce<[number, number][]>((list, n) => {
    const last = list.at(-1);
    return last && n === last[1] + 1 ? [...list.slice(0, -1), [last[0], n]] : [...list, [n, n]];
  }, []);
  const shown = runs.slice(0, MAX_LISTED).map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`));
  const rest = runs.slice(MAX_LISTED).reduce((n, [a, b]) => n + b - a + 1, 0);
  const all = rest ? [...shown, `${rest} more`] : shown;
  return `${pages.length === 1 ? "page" : "pages"} ${all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all.at(-1)}` : all[0]}`;
}

const capital = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);

/** What to tell people about a file's scanned pages when it comes in, or null when it has none. */
export function scanNote(scans: number[], pageCount: number, ocr: boolean): string | null {
  if (!scans.length) return null;
  const whole = scans.length === pageCount;
  if (ocr) return whole ? "Scanned file: reading the page images (OCR). This can take a few minutes." : `Reading ${pageList(scans)} from the page images (OCR), because they look scanned. This can take a few minutes.`;
  const needs = "Scanned pages need OCR, which needs an Anthropic API key.";
  return whole ? `No text found. ${needs}` : `Little or no text found on ${pageList(scans)}. ${needs}`;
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

/** Read some pages of the PDF in `data`. `pages` are their places in that PDF. Returns one string per page. */
async function readBatch(data: Buffer, pages: number[]): Promise<string[]> {
  if (!canOcr()) return pages.map(() => "");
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
            { type: "document", source: { type: "base64", media_type: PDF_MIME, data: data.toString("base64") } },
            {
              type: "text",
              text: `Transcribe ${pageList(pages)} of this PDF. Count the pages from the start of the file, and leave out any page numbers printed on them. Start each page with a line "=== Page N ===" (N is the page's place in the file), then its text. Write nothing else.`,
            },
          ],
        },
      ],
    });
    const res = await stream.finalMessage();
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const first = Math.min(...pages);
    const read = splitOcrPages(text, first, Math.max(...pages));
    return pages.map((p) => read[p - first]);
  } catch (err) {
    friendly(err);
  }
}

/** The text of each page that was read, and the pages that could not be sent. */
export type OcrResult = { text: Map<number, string>; unread: number[] };

/** Read a few pages: cut them out of the file, and if that part is still too big to send, halve it. */
async function readPart(file: Buffer, pages: number[]): Promise<OcrResult> {
  const part = await slicePdf(file, pages).catch((err: unknown) => {
    console.warn("ocr: the pages could not be cut out", err);
    return null;
  });
  if (part && part.length <= MAX_SEND_BYTES) {
    const text = await readBatch(part, pages.map((_, i) => i + 1));
    return { text: new Map(pages.map((p, i) => [p, text[i]])), unread: [] };
  }
  // A PDF that cannot be cut is sent whole when it is small enough.
  if (!part && file.length <= MAX_SEND_BYTES) {
    const text = await readBatch(file, pages);
    return { text: new Map(pages.map((p, i) => [p, text[i]])), unread: [] };
  }
  if (!part || pages.length === 1) return { text: new Map(), unread: pages };
  const half = Math.ceil(pages.length / 2);
  return joined(await readPart(file, pages.slice(0, half)), await readPart(file, pages.slice(half)));
}

const joined = (a: OcrResult, b: OcrResult): OcrResult => ({ text: new Map([...a.text, ...b.text]), unread: [...a.unread, ...b.unread] });

/** Read these pages (counted from 1) of a PDF, a few at a time. */
export async function ocrPdf(file: Buffer, pages: number[]): Promise<OcrResult> {
  const parts = Array.from({ length: Math.ceil(pages.length / PAGES_PER_CALL) }, (_, i) => pages.slice(i * PAGES_PER_CALL, (i + 1) * PAGES_PER_CALL));
  return parts.reduce<Promise<OcrResult>>(async (prev, part) => joined(await prev, await readPart(file, part)), Promise.resolve({ text: new Map(), unread: [] }));
}

/** After a file's text is saved: prepare it for meaning search, and read its contract dates if its Vault tracks them. */
export async function afterReading(orgId: string, documentId: string, version = 1): Promise<void> {
  if (embeddingsOn()) await enqueue("embed", orgId, { documentId }, { uniqueKey: `embed:${documentId}:v${version}` });
  await withOrg(orgId, (db) => readIfTracked(db, orgId, documentId));
}

/** In place of the text of a page that could not be read, so that answers can say it is missing. */
const UNREAD = "[This page is a scan that Whitlock could not read. Open the file to see it.]";

/** What to tell people once the scans are read. */
function readNote(scans: number[], unread: number[], empty: number[], pageCount: number): string {
  const read = scans.length === pageCount ? "Text read from scanned pages (OCR). Check quotes against the original." : `Text on ${pageList(scans)} was read from scans (OCR). Check quotes against the original.`;
  return [
    unread.length < scans.length && read,
    unread.length > 0 && `${capital(pageList(unread))} could not be read, because the scan is too big to send. Save it at a lower resolution and upload the file again.`,
    empty.length > 0 && `No text was found on ${pageList(empty)}.`,
  ].filter(Boolean).join(" ");
}

// Postgres text cannot hold NUL characters.
// Accepts: the NUL character, as in "a\u0000b". Rejects: any other character, as in "ab".
// https://regex101.com/?regex=%5Cu0000&flags=g&testString=a%00b
const NUL_RE = /\u0000/g;

/** Job: OCR one uploaded document and save its pages and search chunks. */
export async function ocrDocument(orgId: string, userId: string | null, documentId: string): Promise<void> {
  const doc = await withOrg(orgId, async (db) => {
    const r = await db.query<{ vault_id: string; filename: string; mime_type: string; storage_key: string; page_count: number; version: number }>(
      "SELECT vault_id, filename, mime_type, storage_key, page_count, version FROM documents WHERE id = $1",
      [documentId],
    );
    const typed = await db.query<{ text: string }>("SELECT text FROM document_pages WHERE document_id = $1 ORDER BY page_no", [documentId]);
    return r.rows[0] ? { ...r.rows[0], pages: typed.rows.map((p) => p.text) } : null;
  });
  if (!doc) return;
  const scans = scannedPages(doc.mime_type, doc.pages);
  const { text, unread } = await ocrPdf(await getFile(doc.storage_key), scans);
  const read = new Map([...text].map(([n, t]) => [n, t.replace(NUL_RE, "")]));
  // The few typed words of a scanned page (a stamp, a page number) stay if the picture gave less.
  const words = doc.pages.map((typed, i) => ((read.get(i + 1)?.length ?? 0) >= typed.trim().length ? (read.get(i + 1) ?? typed) : typed));
  if (!words.some((p) => p.trim())) throw new JobError(unread.length ? "The scanned pages are too big to send. Save the file at a lower resolution and upload it again." : "No text could be read from the scanned pages.");
  const pages = words.map((p, i) => (unread.includes(i + 1) ? [p.trim(), UNREAD].filter(Boolean).join("\n") : p));
  const empty = scans.filter((n) => !pages[n - 1].trim());
  const chunks = chunkPages(pages);
  const charCount = pages.reduce((n, p) => n + p.length, 0);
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
      [documentId, charCount, readNote(scans, unread, empty, pages.length), guessDocType(doc.filename, pages[0] ?? "")],
    );
    await audit(db, orgId, userId, "document.ocr", doc.filename, { documentId, pages: scans.length, unread: unread.length });
  });
  await afterReading(orgId, documentId, doc.version);
}

/** Job failed for good: the file is still usable, with the text of its typed pages if it has any. */
export async function ocrFailed(orgId: string, documentId: string, message: string): Promise<void> {
  const doc = await withOrg(orgId, async (db) => {
    const r = await db.query<{ mime_type: string; version: number }>("SELECT mime_type, version FROM documents WHERE id = $1 AND status = 'processing'", [documentId]);
    if (!r.rows[0]) return null;
    const pages = (await db.query<{ text: string }>("SELECT text FROM document_pages WHERE document_id = $1 ORDER BY page_no", [documentId])).rows.map((p) => p.text);
    const scans = scannedPages(r.rows[0].mime_type, pages);
    const some = scans.length < pages.length;
    const note = some ? `The text on ${pageList(scans)} could not be read (OCR failed): ${message}` : `OCR failed: ${message}`;
    await db.query("UPDATE documents SET status = 'ready', error = $2 WHERE id = $1", [documentId, note]);
    return { version: r.rows[0].version, some };
  });
  if (doc?.some) await afterReading(orgId, documentId, doc.version);
}
