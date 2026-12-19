import "server-only";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export const ACCEPTED = {
  "application/pdf": [".pdf"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "text/plain": [".txt"],
  "text/markdown": [".md"],
  "message/rfc822": [".eml"],
  "application/vnd.ms-outlook": [".msg"],
} as const;

export const MAIL_TYPES: readonly string[] = ["message/rfc822", "application/vnd.ms-outlook"];

export function detectType(filename: string): keyof typeof ACCEPTED | null {
  const lower = filename.toLowerCase();
  for (const [mime, exts] of Object.entries(ACCEPTED)) {
    if ((exts as readonly string[]).some((e) => lower.endsWith(e))) return mime as keyof typeof ACCEPTED;
  }
  return null;
}

// Plain-text files have no real pages. Split them into "pages" of about this
// many characters so citations still point somewhere useful.
const TEXT_PAGE_CHARS = 3000;

export function splitTextPages(text: string): string[] {
  const clean = text.replace(/\r\n/g, "\n");
  if (clean.length <= TEXT_PAGE_CHARS) return [clean];
  const pages: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + TEXT_PAGE_CHARS, clean.length);
    if (end < clean.length) {
      const para = clean.lastIndexOf("\n\n", end);
      const line = clean.lastIndexOf("\n", end);
      if (para > start + TEXT_PAGE_CHARS / 2) end = para;
      else if (line > start + TEXT_PAGE_CHARS / 2) end = line;
    }
    pages.push(clean.slice(start, end));
    start = end;
  }
  return pages;
}

/** Extract text, one string per page. Throws a readable error for bad files. */
export async function extractPages(data: Buffer, mime: keyof typeof ACCEPTED): Promise<string[]> {
  if (MAIL_TYPES.includes(mime)) {
    const { parseMail, mailText } = await import("./mail");
    return splitTextPages(mailText(await parseMail(mime === "application/vnd.ms-outlook" ? "x.msg" : "x.eml", data)));
  }
  if (mime === "application/pdf") {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(data));
    const { text } = await extractText(pdf, { mergePages: false });
    return text.map((t) => t.trim());
  }
  if (mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: data });
    return splitTextPages(value);
  }
  return splitTextPages(data.toString("utf8"));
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
