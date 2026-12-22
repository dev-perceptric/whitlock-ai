import "server-only";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
/** Files sent straight to storage and read by a background job. 200 MB. */
export const MAX_FILE_BYTES = 209_715_200;

export const ACCEPTED = {
  "application/pdf": [".pdf"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "text/plain": [".txt"],
  "text/markdown": [".md"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": [".pptx"],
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

/** The filled-in fields of one page, as "Name: value". Empty fields and buttons are left out. */
function formText(fields: { name: string; type: string; value: string | null }[]): string {
  const filled = fields.filter((f) => f.value?.trim() && f.value !== "Off" && f.type !== "button");
  return filled.length ? `Form fields:\n${filled.map((f) => `${f.name}: ${f.value?.trim()}`).join("\n")}` : "";
}

/** Extract text, one string per page. Throws a readable error for bad files. */
export async function extractPages(data: Buffer, mime: keyof typeof ACCEPTED): Promise<string[]> {
  if (MAIL_TYPES.includes(mime)) {
    const { parseMail, mailText } = await import("./mail");
    return splitTextPages(mailText(await parseMail(mime === "application/vnd.ms-outlook" ? "x.msg" : "x.eml", data)));
  }
  if (mime === "application/pdf") {
    const { extractFormFields, extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(data));
    const { text } = await extractText(pdf, { mergePages: false });
    // What people typed into a form is stored apart from the page text. A damaged form should not lose the file.
    const fields = await extractFormFields(pdf).catch(() => []);
    return text.map((t, i) => [t.trim(), formText(fields.filter((f) => (f.pageNumber ?? 1) === i + 1))].filter(Boolean).join("\n\n"));
  }
  if (mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
    const { sheetTexts } = await import("./office-text");
    // Long sheets are split, and each part keeps the sheet's name.
    return (await sheetTexts(data)).flatMap((s) => splitTextPages(s.text).map((t) => `${s.title}\n${t.trim()}`));
  }
  if (mime === "application/vnd.openxmlformats-officedocument.presentationml.presentation") {
    const { slideTexts } = await import("./office-text");
    return slideTexts(data);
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
