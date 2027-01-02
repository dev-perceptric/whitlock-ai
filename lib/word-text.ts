import JSZip from "jszip";
import { checkUnpacked, wordExtras } from "./office-text";
import { boldIn, openXml, paragraphsOf, textOf } from "./redline-xml";
import { headingOf, Sections } from "./sections";
import { childOf, WordNumbers } from "./word-numbers";

// Reads a Word file the way a person sees it: clause numbers, headings, tables and pages.
// The reading view, the AI and the search all use this one reading of the file.

export type Cell = { table: number; row: number; col: number };
export type Block = {
  /** The paragraph's place in the file, from 0. Edits use it. */
  i: number;
  text: string;
  /** The number Word shows before it, such as "3.2" or "(a)". It is not part of the text. */
  label: string;
  /** The section it is in, such as "3.2(a)" or "Exhibit B, 4". */
  section: string;
  page: number;
  /** A heading's depth from 1, or 0. */
  level: number;
  /** What the outline calls it, when it starts a part of the file. */
  title?: string;
  cell?: Cell;
  /** Parts of the text in bold, as [start, end]. */
  bold?: [number, number][];
};
export type WordFile = { blocks: Block[]; /** Whether the pages are the ones Word made. */ paged: boolean };

const MAX_PAGE_CHARS = 12_000;
/** A file with no page marks is cut into parts of about this size. */
const PART_CHARS = 3000;
const PATHS = { body: "word/document.xml", numbers: "word/numbering.xml", styles: "word/styles.xml" };

type Spot = { page: number; cell?: Cell; gone: boolean };
type Walk = { page: number; marks: number; tables: number; spots: Map<Element, Spot>; cell?: Cell; open: { spot: Spot; words: boolean } | null };

const ELEMENT = 1;
const kids = (el: Node): Element[] => Array.from({ length: el.childNodes.length }, (_, i) => el.childNodes[i]).filter((n): n is Element => n.nodeType === ELEMENT);

/** Note the page and table cell of each paragraph, in one pass over the file. */
function walk(el: Element, w: Walk): void {
  const name = el.localName ?? "";
  if (name === "Fallback") return;
  if (name === "lastRenderedPageBreak") {
    w.page += 1;
    w.marks += 1;
    if (w.open && !w.open.words) w.open.spot.page = w.page;
    return;
  }
  if (name === "t" && w.open && el.textContent) w.open.words = true;
  if (name === "p") {
    const was = w.open;
    const gone = Boolean(childOf(childOf(childOf(el, "pPr"), "rPr"), "del"));
    w.open = { spot: { page: w.page, cell: w.cell, gone }, words: false };
    w.spots.set(el, w.open.spot);
    kids(el).forEach((k) => walk(k, w));
    w.open = was;
    return;
  }
  // A table inside a table is read as part of the outer one's cell.
  if (name === "tbl" && !w.cell) {
    const table = w.tables++;
    rowsOf(el).forEach((tr, row) => cellsOf(tr).forEach((tc, col) => {
      w.cell = { table, row, col };
      kids(tc).forEach((k) => walk(k, w));
    }));
    w.cell = undefined;
    return;
  }
  kids(el).forEach((k) => walk(k, w));
}

/** Rows and cells can sit inside content controls. */
const inside = (el: Element, name: string): Element[] => kids(el).flatMap((k) => (k.localName === name ? [k] : ["sdt", "sdtContent", "customXml", "ins"].includes(k.localName ?? "") ? inside(k, name) : []));
const rowsOf = (tbl: Element) => inside(tbl, "tr");
const cellsOf = (tr: Element) => inside(tr, "tc");

export async function readWord(data: Uint8Array): Promise<WordFile> {
  const zip = await JSZip.loadAsync(data);
  checkUnpacked(zip);
  const part = async (path: string) => {
    const xml = await zip.file(path)?.async("string");
    return xml ? openXml(xml) : null;
  };
  const [doc, numbering, styles] = await Promise.all([part(PATHS.body), part(PATHS.numbers), part(PATHS.styles)]);
  if (!doc) throw new Error("This Word file has no document body.");
  const w: Walk = { page: 1, marks: 0, tables: 0, spots: new Map(), open: null };
  walk(doc.documentElement, w);
  const numbers = new WordNumbers(numbering, styles);
  const sections = new Sections();
  const blocks = paragraphsOf(doc).map((p, i): Block => {
    const text = textOf(p);
    const spot = w.spots.get(p) ?? { page: 1, gone: false };
    // A paragraph someone deleted with tracked changes no longer counts.
    const label = spot.gone && !text ? "" : numbers.next(p);
    const marked = boldIn(p, numbers.isBold(p));
    const allBold = !!text.trim() && marked.length > 0 && !text.replace(/./gs, (c, at: number) => (marked.some(([a, b]) => at >= a && at < b) ? "" : c)).trim();
    const heading = spot.cell ? null : headingOf(text, { label, bold: allBold, level: numbers.headingLevel(p) });
    return {
      i,
      text,
      label,
      section: text.trim() || label ? sections.next(text, label) : sections.now(),
      page: spot.page,
      level: heading?.whole ? heading.level : 0,
      ...(heading && { title: heading.title }),
      ...(spot.cell && { cell: spot.cell }),
      ...(marked.length && !heading?.whole && { bold: marked }),
    };
  });
  const sizes = new Map<number, number>();
  blocks.forEach((b) => sizes.set(b.page, (sizes.get(b.page) ?? 0) + b.text.length));
  // Few marks on a long file mean another program added text after Word last laid it out.
  const paged = w.marks > 0 && [...sizes.values()].every((n) => n <= MAX_PAGE_CHARS);
  return { blocks: paged ? blocks : inParts(blocks), paged };
}

/** Without page marks from Word, cut the file into parts at a paragraph, so search and the AI can take it in pieces. */
function inParts(blocks: Block[]): Block[] {
  const at = { page: 1, size: 0 };
  return blocks.map((b, k) => {
    const sameRow = b.cell && blocks[k - 1]?.cell?.table === b.cell.table && blocks[k - 1]?.cell?.row === b.cell.row;
    if (at.size && !sameRow && at.size + b.text.length > PART_CHARS) Object.assign(at, { page: at.page + 1, size: 0 });
    at.size += b.text.length + 2;
    return { ...b, page: at.page };
  });
}

/** The file with its footnotes, headers and comments at the end. Those have a place below 0, because they can't be edited here. */
export async function readWordAll(data: Buffer): Promise<WordFile> {
  const [file, extras] = await Promise.all([readWord(data), wordExtras(data).catch(() => [])]);
  const last = file.blocks.reduce((n, b) => Math.max(n, b.page), 1);
  const more = extras.flatMap(({ title, text }, k) => [{ text: title, level: 2, title }, ...text.split("\n").map((t) => ({ text: t, level: 0 }))].map((b) => ({ ...b, label: "", section: "", page: last + k + 1 })));
  return { ...file, blocks: [...file.blocks, ...more.map((b, k) => ({ ...b, i: -1 - k }))] };
}

const line = (b: Block) => [b.label, b.text].filter(Boolean).join(" ");

/** The file as text, one string per page. Each table row is one line, with its cells between bars. */
export function wordPages({ blocks }: WordFile): string[] {
  const last = blocks.reduce((n, b) => Math.max(n, b.page), 1);
  const pages = Array.from({ length: last }, () => [] as Block[]);
  blocks.forEach((b) => pages[b.page - 1].push(b));
  return pages.map((list) => {
    const out: string[] = [];
    let k = 0;
    while (k < list.length) {
      const cell = list[k].cell;
      if (!cell) {
        out.push(line(list[k++]), "");
        continue;
      }
      const row: string[] = [];
      for (; k < list.length && list[k].cell?.table === cell.table && list[k].cell?.row === cell.row; k++) {
        const col = list[k].cell!.col;
        row[col] = [row[col], line(list[k])].filter(Boolean).join(" ");
      }
      out.push(Array.from(row, (c) => c ?? "").join(" | "));
      if (list[k]?.cell?.table !== cell.table) out.push("");
    }
    return out.join("\n");
  });
}

const BLANK = /\n\s*\n/;
/** A PDF line at least this much of the longest one probably ran to the edge, so its sentence goes on below. */
const FULL_LINE = 0.7;

/** Other files as blocks, from their saved text. `printed` is for a PDF, where a line ends at the edge of the page and not where a sentence does. */
export function textBlocks(pages: string[], printed = false): Block[] {
  const sections = new Sections();
  const parts = pages.flatMap((text, p) =>
    text.split(BLANK).flatMap((part) => (printed ? printedBlocks(part, widest(text)) : splitAtHeadings(part)).map((t) => ({ text: t, page: p + 1 }))),
  );
  return parts.map(({ text, page }, i) => {
    const heading = headingOf(text);
    return { i, text, label: "", section: sections.next(text), page, level: heading?.whole ? heading.level : 0, ...(heading && { title: heading.title }) };
  });
}

const widest = (text: string) => text.split("\n").reduce((n, l) => Math.max(n, l.trim().length), 0);

/** Join the lines of a PDF back into paragraphs. */
function printedBlocks(text: string, width: number): string[] {
  const out: { text: string; closed: boolean }[] = [];
  text.split("\n").map((l) => l.trim()).filter(Boolean).forEach((l) => {
    const last = out.at(-1);
    const heading = headingOf(l);
    const closed = Boolean(heading?.whole) || l.length < width * FULL_LINE;
    if (!last || last.closed || heading) out.push({ text: l, closed });
    else Object.assign(last, { text: `${last.text} ${l}`, closed });
  });
  return out.map((b) => b.text);
}

/** Keep the lines of a text file. A line that is a heading or opens a clause starts a new block. */
function splitAtHeadings(text: string): string[] {
  return text
    .split("\n")
    .reduce<{ lines: string[]; closed: boolean }[]>((out, l) => {
      const heading = headingOf(l);
      const last = out.at(-1);
      if (!last || last.closed || heading) out.push({ lines: [l], closed: Boolean(heading?.whole) });
      else last.lines.push(l);
      return out;
    }, [])
    .map((b) => b.lines.join("\n").trimEnd())
    .filter((t) => t.trim());
}
