import { DOMParser } from "@xmldom/xmldom";
import JSZip from "jszip";

// Reads the words in Excel and PowerPoint files, and the parts of a Word file around its main text.
// All are zips of XML.

const MAX_XML_BYTES = 80 * 1024 * 1024;
const MAX_ROWS = 20_000;
/** A wider gap between two filled cells is shown as one empty cell. */
const MAX_GAP = 30;
const LETTERS = 26;
const CODE_A = 64;
const DAY_MS = 86_400_000;
const EPOCH = Date.UTC(1899, 11, 30);
const EPOCH_1904 = Date.UTC(1904, 0, 1);
const DATE_LENGTH = 10;
const MINUTE_LENGTH = 16;
// Excel's built-in date formats: 14 to 22, and 45 to 47.
const BUILT_IN_DATES = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);

type Parts = { read: (path: string) => Promise<Document | null>; has: (path: string) => boolean };

/** Refuse a small file that unpacks into a huge one. JSZip knows the real size but does not list it in its types. */
export function checkUnpacked(zip: JSZip): void {
  const size = Object.values(zip.files).filter((f) => f.name.endsWith(".xml")).reduce((n, f) => n + ((f as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0), 0);
  if (size > MAX_XML_BYTES) throw new Error("This file is too large to read.");
}

async function open(data: Buffer): Promise<Parts> {
  const zip = await JSZip.loadAsync(data);
  checkUnpacked(zip);
  return {
    has: (path) => Boolean(zip.file(path)),
    read: async (path) => {
      const text = await zip.file(path)?.async("text");
      return text ? (new DOMParser().parseFromString(text, "text/xml") as unknown as Document) : null;
    },
  };
}

/** Every element with this name, whatever its prefix. Files name the same tag "sheet" or "x:sheet". */
function all(from: Document | Element | null, name: string): Element[] {
  if (!from) return [];
  const list = from.getElementsByTagName("*");
  return Array.from({ length: list.length }, (_, i) => list.item(i)).filter((e): e is Element => e?.nodeName.split(":").at(-1) === name);
}

const attr = (e: Element | undefined, name: string) => e?.getAttribute(name) ?? "";
const textOf = (from: Element, tag: string) => all(from, tag).map((t) => t.textContent ?? "").join("");

/** Where each relationship id points, as a path inside the zip. */
async function links(parts: Parts, folder: string, file: string): Promise<Map<string, { target: string; type: string }>> {
  const doc = await parts.read(`${folder}/_rels/${file}.rels`);
  return new Map(
    all(doc, "Relationship").map((r) => {
      const target = attr(r, "Target");
      const full = new URL(target, `http://x/${folder}/`).pathname.slice(1);
      return [attr(r, "Id"), { target: decodeURIComponent(full), type: attr(r, "Type") }];
    }),
  );
}

const relId = (e: Element) => Array.from({ length: e.attributes.length }, (_, i) => e.attributes.item(i)).find((a) => a?.name.endsWith(":id"))?.value ?? "";

/** Column "A" is 0, "AA" is 26. The digits of a cell name are ignored. */
const columnOf = (cell: string) => Array.from(cell).filter((c) => c >= "A" && c <= "Z").reduce((n, c) => n * LETTERS + c.charCodeAt(0) - CODE_A, 0) - 1;

/** A custom format is a date when it has a day, month or year letter outside quotes and [brackets]. */
function isDateFormat(code: string): boolean {
  // Quoted text, bracketed parts and escaped letters. Matches "\"USD\"" and "[Red]"; rejects "dd/mm".
  // https://regex101.com/?regex=%22%5B%5E%22%5D*%22%7C%5C%5B%5B%5E%5C%5D%5D*%5C%5D%7C%5C%5C.&flags=g&testString=%5BRed%5D%22USD%22%20dd%2Fmm
  const bare = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "").toLowerCase();
  return !bare.includes("general") && Array.from("ymd").some((c) => bare.includes(c));
}

function dateText(serial: number, epoch: number): string {
  const at = new Date(epoch + Math.round(serial * DAY_MS));
  if (Number.isNaN(at.getTime())) return String(serial);
  const iso = at.toISOString();
  if (serial < 1) return iso.slice(DATE_LENGTH + 1, MINUTE_LENGTH);
  return Number.isInteger(serial) ? iso.slice(0, DATE_LENGTH) : iso.slice(0, MINUTE_LENGTH).replace("T", " ");
}

type Book = { shared: string[]; dates: boolean[]; epoch: number };

function cellText(c: Element, book: Book): string {
  const type = attr(c, "t");
  if (type === "inlineStr") return textOf(c, "t");
  const value = textOf(c, "v");
  if (type === "s") return book.shared[Number(value)] ?? "";
  if (type === "b") return value === "1" ? "TRUE" : "FALSE";
  if (!value) return all(c, "f").length ? `=${textOf(c, "f")}` : "";
  return !type && book.dates[Number(attr(c, "s"))] ? dateText(Number(value), book.epoch) : value;
}

function rowText(row: Element, book: Book): string {
  const cells = all(row, "c").reduce<{ out: string[]; next: number }>(
    ({ out, next }, c) => {
      const text = cellText(c, book).split(/\s+/).join(" ").trim();
      const at = attr(c, "r") ? columnOf(attr(c, "r")) : next;
      if (!text) return { out, next };
      const gap = at - next > MAX_GAP ? 1 : Math.max(0, at - next);
      return { out: [...out, ...Array.from({ length: gap }, () => ""), text], next: at + 1 };
    },
    { out: [], next: 0 },
  ).out;
  return cells.length ? `Row ${attr(row, "r") || "?"}: ${cells.join(" | ")}` : "";
}

/** One text per sheet that has something in it. Each row keeps its number, so an answer can be found again. */
export async function sheetTexts(data: Buffer): Promise<{ title: string; text: string }[]> {
  const parts = await open(data);
  const [workbook, styles, strings, rels] = await Promise.all([parts.read("xl/workbook.xml"), parts.read("xl/styles.xml"), parts.read("xl/sharedStrings.xml"), links(parts, "xl", "workbook.xml")]);
  if (!workbook) throw new Error("This is not an Excel file.");
  const custom = new Map(all(styles, "numFmt").map((f) => [Number(attr(f, "numFmtId")), attr(f, "formatCode")]));
  const book: Book = {
    shared: all(strings, "si").map((si) => textOf(si, "t")),
    dates: all(all(styles, "cellXfs")[0] ?? null, "xf").map((x) => {
      const id = Number(attr(x, "numFmtId"));
      return BUILT_IN_DATES.has(id) || isDateFormat(custom.get(id) ?? "");
    }),
    epoch: ["1", "true"].includes(attr(all(workbook, "workbookPr")[0], "date1904")) ? EPOCH_1904 : EPOCH,
  };
  const sheets = await Promise.all(
    all(workbook, "sheet").map(async (s) => {
      const rows = all(await parts.read(rels.get(relId(s))?.target ?? ""), "row");
      const lines = rows.slice(0, MAX_ROWS).map((r) => rowText(r, book)).filter(Boolean);
      const more = rows.length > MAX_ROWS ? [`(Only the first ${MAX_ROWS} rows of this sheet were read.)`] : [];
      return { title: `Sheet: ${attr(s, "name")}${attr(s, "state").toLowerCase().includes("hidden") ? " (hidden)" : ""}`, text: [...lines, ...more].join("\n") };
    }),
  );
  return sheets.filter((s) => s.text);
}

const paragraphs = (doc: Document | null) => all(doc, "p").map((p) => textOf(p, "t").trim()).filter(Boolean).join("\n");

/** One text per slide, in the order they are shown, with the speaker notes. */
export async function slideTexts(data: Buffer): Promise<string[]> {
  const parts = await open(data);
  const deck = await parts.read("ppt/presentation.xml");
  if (!deck) throw new Error("This is not a PowerPoint file.");
  const rels = await links(parts, "ppt", "presentation.xml");
  return Promise.all(
    all(deck, "sldId").map(async (id) => {
      const file = rels.get(relId(id))?.target ?? "";
      const at = file.lastIndexOf("/");
      const own = await links(parts, file.slice(0, at), file.slice(at + 1));
      const notes = [...own.values()].find((l) => l.type.endsWith("/notesSlide"));
      const said = notes ? paragraphs(await parts.read(notes.target)) : "";
      return [paragraphs(await parts.read(file)), said && `Speaker notes:\n${said}`].filter(Boolean).join("\n\n");
    }),
  );
}

/** True when the element sits inside another one with this name. */
const within = (e: Element, name: string): boolean => {
  const up = e.parentNode as Element | null;
  return Boolean(up?.nodeName) && (up?.nodeName.split(":").at(-1) === name || within(up as Element, name));
};

/** The paragraphs of a note, header or comment. Word keeps a second copy of some boxes for old programs ("Fallback"), which is left out. */
function wordText(from: Document | Element): string {
  return all(from, "p")
    .filter((p) => !within(p, "p") && !within(p, "Fallback"))
    .map((p) => all(p, "t").filter((t) => !within(t, "Fallback")).map((t) => t.textContent ?? "").join("").trim())
    .filter(Boolean)
    .join("\n");
}

/** The ids in the order the main text mentions them, so the numbers match the ones Word shows. */
const mentioned = (main: Document | null, tag: string) => Array.from(new Set(all(main, tag).map((r) => attr(r, "w:id"))));

/**
 * What a Word file says outside its main text: footnotes, endnotes, headers, footers and comments.
 * One section for each kind that has words in it.
 */
export async function wordExtras(data: Buffer): Promise<{ title: string; text: string }[]> {
  const parts = await open(data);
  const start = all(await parts.read("_rels/.rels"), "Relationship").find((r) => attr(r, "Type").endsWith("/officeDocument"));
  const target = attr(start, "Target") || "word/document.xml";
  const file = target.startsWith("/") ? target.slice(1) : target;
  const at = file.lastIndexOf("/");
  const own = [...(await links(parts, file.slice(0, at), file.slice(at + 1))).values()];
  const docs = async (kind: string) => (await Promise.all(own.filter((l) => l.type.endsWith(`/${kind}`)).map((l) => parts.read(l.target)))).filter((d): d is Document => !!d);
  const main = await parts.read(file);

  const notes = async (kind: "footnote" | "endnote", name: string) => {
    const order = mentioned(main, `${kind}Reference`);
    const byId = new Map((await docs(`${kind}s`)).flatMap((d) => all(d, kind)).map((n) => [attr(n, "w:id"), wordText(n)] as const));
    return order.map((id, i) => ({ n: i + 1, text: byId.get(id) ?? "" })).filter((x) => x.text).map((x) => `${name} ${x.n}: ${x.text}`);
  };
  const edges = async (kind: "header" | "footer") => Array.from(new Set((await docs(kind)).map(wordText).filter(Boolean)));
  const comments = (await docs("comments")).flatMap((d) => all(d, "comment")).map((c) => ({ by: attr(c, "w:author"), text: wordText(c) })).filter((c) => c.text);

  return [
    { title: "Footnotes", lines: await notes("footnote", "Footnote") },
    { title: "Endnotes", lines: await notes("endnote", "Endnote") },
    { title: "Page headers", lines: await edges("header") },
    { title: "Page footers", lines: await edges("footer") },
    { title: "Comments in the file", lines: comments.map((c) => `Comment${c.by ? ` by ${c.by}` : ""}: ${c.text}`) },
  ]
    .filter((s) => s.lines.length)
    .map((s) => ({ title: s.title, text: s.lines.join("\n") }));
}
