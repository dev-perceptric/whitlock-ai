// Turns a file into text, one string per page. This runs in its own thread in production
// (see parse-away.ts), so it must not touch the database or the network.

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

export type FileType = keyof typeof ACCEPTED;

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

/** A PDF with only some of the pages (counted from 1). */
export async function cutPages(data: Buffer, pages: number[]): Promise<Buffer> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(data));
  try {
    return Buffer.from(await pdf.extractPages([{ document: null, includePages: pages.map((p) => p - 1) }]));
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** How much of the start of a text file to look at when guessing its encoding. */
const SAMPLE_BYTES = 4096;
/** Plain English in UTF-16 has a zero in nearly every second byte. */
const ZERO_SHARE = 0.3;
const PAIR = 2;

/** A text file's words, whatever program saved it: UTF-8, UTF-16 or the older Windows encoding. */
export function decodeText(data: Buffer): string {
  const starts = (...bytes: number[]) => bytes.every((b, i) => data[i] === b);
  const as = (encoding: string) => new TextDecoder(encoding).decode(data);
  if (starts(0xff, 0xfe)) return as("utf-16le");
  if (starts(0xfe, 0xff)) return as("utf-16be");
  const sample = data.subarray(0, SAMPLE_BYTES);
  const zeros = (odd: number) => sample.filter((b, i) => b === 0 && i % PAIR === odd).length / (sample.length / PAIR || 1);
  if (zeros(1) > ZERO_SHARE && zeros(0) < ZERO_SHARE) return as("utf-16le");
  if (zeros(0) > ZERO_SHARE && zeros(1) < ZERO_SHARE) return as("utf-16be");
  const text = as("utf-8");
  // Bytes that are not UTF-8 come out as U+FFFD. A stray one is damage; mostly those means another encoding.
  const wide = Array.from(text).filter((c) => c > "\u007f");
  const bad = wide.filter((c) => c === "\ufffd").length;
  return bad > wide.length - bad ? as("windows-1252") : text;
}

/** The main text of a Word file, with its clause numbers and tables. A file this cannot follow is still read for its words. */
async function wordMain(data: Buffer): Promise<string[]> {
  const { readWord, wordPages } = await import("./word-text");
  try {
    return wordPages(await readWord(data));
  } catch (err) {
    console.warn("word text", err);
    const mammoth = await import("mammoth");
    return splitTextPages((await mammoth.extractRawText({ buffer: data })).value);
  }
}

/** Extract text, one string per page. Throws a readable error for bad files. */
export async function readFile(data: Buffer, mime: keyof typeof ACCEPTED): Promise<string[]> {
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
    const main = await wordMain(data);
    const { wordExtras } = await import("./office-text");
    const extras = await wordExtras(data).catch(() => [{ title: "Notes, headers and comments", text: "(Whitlock could not read the footnotes, endnotes, headers, footers or comments of this file.)" }]);
    return [...main, ...extras.flatMap((s) => splitTextPages(s.text).map((t) => `${s.title}\n${t.trim()}`))];
  }
  return splitTextPages(decodeText(data));
}
