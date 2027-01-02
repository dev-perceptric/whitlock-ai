import "server-only";
import { parseMail, type ParsedMail } from "./mail";
import { canReadAway, runAway } from "./parse-away";
import { cutPages, readFile, type FileType } from "./parse-file";
import { readWordAll, type WordFile } from "./word-text";

export { ACCEPTED, detectType, MAIL_TYPES, splitTextPages } from "./parse-file";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
/** Files sent straight to storage and read by a background job. 200 MB. */
export const MAX_FILE_BYTES = 209_715_200;

/** The text of a file, one string per page. */
export async function extractPages(data: Buffer, mime: FileType): Promise<string[]> {
  return canReadAway() ? runAway({ kind: "pages", mime, data }) : readFile(data, mime);
}

/** A smaller PDF with only these pages (counted from 1), in the order given. */
export async function slicePdf(data: Buffer, pages: number[]): Promise<Buffer> {
  return canReadAway() ? runAway({ kind: "slice", pages, data }) : cutPages(data, pages);
}

/** A Word file laid out for reading: clause numbers, headings, tables and pages. */
export async function readWordFile(data: Buffer): Promise<WordFile> {
  return canReadAway() ? runAway({ kind: "word", data }) : readWordAll(data);
}

/** A saved email and its attachments. */
export async function readMail(filename: string, data: Buffer): Promise<ParsedMail> {
  return canReadAway() ? runAway({ kind: "mail", filename, data }) : parseMail(filename, data);
}

export type Chunk = { page_no: number; seq: number; text: string };

const CHUNK_CHARS = 1200;
const CHUNK_OVERLAP = 150;

/** Split pages into overlapping chunks for search. Chunks never cross pages. */
export function chunkPages(pages: string[]): Chunk[] {
  const chunks: Chunk[] = [];
  let seq = 0;
  pages.forEach((pageText, i) => {
    const text = pageText.replace(/\s+/g, " ").trim();
    if (!text) return;
    let start = 0;
    while (start < text.length) {
      let end = Math.min(start + CHUNK_CHARS, text.length);
      if (end < text.length) {
        const space = text.lastIndexOf(" ", end);
        if (space > start + CHUNK_CHARS / 2) end = space;
      }
      chunks.push({ page_no: i + 1, seq: seq++, text: text.slice(start, end).trim() });
      if (end >= text.length) break;
      start = Math.max(end - CHUNK_OVERLAP, start + 1);
    }
  });
  return chunks;
}
