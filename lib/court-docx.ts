import "server-only";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  FrameAnchorType,
  FrameWrap,
  Header,
  LineRuleType,
  Packer,
  PageBorderOffsetFrom,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  
  WidthType,
  HeightRule,
  type IParagraphOptions,
  type ISectionOptions,
} from "docx";
import { counselLines, linesIn, type Court } from "./court-paper";
import { linesOf, markdownToDocx, runs, type Line } from "./docx";

// A draft laid out as a court filing: caption, double-spaced body, signature block and page numbers.
//
// Two papers:
// - Standard: letter size, 1 inch margins, 12 point, double-spaced. It has what Federal Rules of
//   Civil Procedure 10(a) and 11(a) ask for. Local rules can ask for more.
// - California: the 28 numbered lines state courts use. California Rules of Court 2.104 to 2.111.
//
// On California paper every line of type is exactly 24 points tall and nothing adds space between
// lines, so each one lands beside a number however the lawyer edits the file.

const FONT = "Times New Roman";
const SIZE = 24; // 12 pt, in half points
const FOOTER_SIZE = 20; // 10 pt, the smallest rule 2.110(c) allows
const TWIPS_PER_INCH = 1440;
const inch = (n: number) => Math.round(n * TWIPS_PER_INCH);
const LETTER = { width: inch(8.5), height: inch(11) };

const DOUBLE = 480; // 24 pt
const SINGLE = 240;
const NUMBERED_LINES = 28;
const COUNSEL_LINES = 7;
const COURT_LINES = 3; // lines 8 to 10
const INDENT = inch(0.5);
const SIGN_INDENT = inch(3.25);
const RULE = { style: BorderStyle.SINGLE, size: 6, color: "000000" };
const NONE = { style: BorderStyle.NONE, size: 0, color: "auto" };
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };
const SIGN_LINE = "______________________________";

type Layout = {
  numbered: boolean;
  textWidth: number;
  /** Spacing for the body, and for the parts a court lets you set closer together. */
  body: IParagraphOptions["spacing"];
  tight: IParagraphOptions["spacing"];
  /** Space under a close-set block. California lines leave none. */
  gap: number;
};

const CA_SPACING = { line: DOUBLE, lineRule: LineRuleType.EXACT, before: 0, after: 0 };
const LAYOUTS: Record<Court["paper"], Layout> = {
  standard: { numbered: false, textWidth: inch(6.5), body: { line: DOUBLE, lineRule: LineRuleType.AUTO }, tight: { line: SINGLE, lineRule: LineRuleType.AUTO }, gap: SINGLE },
  california: { numbered: true, textWidth: inch(6.5), body: CA_SPACING, tight: CA_SPACING, gap: 0 },
};

const plain = (text: string, bold = false) => new TextRun({ text, bold });
const line = (text: string, o: IParagraphOptions = {}, bold = false) => new Paragraph({ ...o, children: [plain(text, bold)] });
const blank = (l: Layout) => new Paragraph({ spacing: l.tight, children: [] });

function cell(children: Paragraph[], width: number, o: { left?: number; borders?: object } = {}): TableCell {
  return new TableCell({ width: { size: width, type: WidthType.DXA }, margins: { top: 0, bottom: 0, left: o.left ?? 0, right: 0 }, borders: { top: NONE, bottom: NONE, left: NONE, right: NONE, ...o.borders }, children });
}

const grid = (widths: number[], rows: TableRow[]) => new Table({ width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED, borders: NO_BORDERS, rows });

const plural = (role: string, names: string[]) => (names.length > 1 && !role.endsWith("s") ? `${role}s` : role);

/** The parties on the left, the case number and what the paper is on the right. */
function caption(c: Court, l: Layout): Table {
  const half = l.textWidth / 2;
  const p = { spacing: l.tight };
  const spacer = l.numbered ? [] : [blank(l)];
  const side = (text: string, role: string, end: string) => {
    const names = linesIn(text);
    return [...names.map((n) => line(`${n.replace(/,$/, "")},`, p)), ...spacer, line(`${plural(role, names)}${end}`, { ...p, indent: { left: inch(1) } })];
  };
  const left = [...side(c.first, c.firstRole, ","), ...spacer, line("v.", { ...p, indent: { left: INDENT } }), ...spacer, ...side(c.second, c.secondRole, "."), ...spacer];
  const right = [
    line(`Case No. ${c.caseNumber.trim() || "____________________"}`, p),
    ...spacer,
    line(c.title.trim().toUpperCase(), p, true),
    ...spacer,
    ...(c.judge.trim() ? [line(`Judge: ${c.judge.trim()}`, p)] : []),
    ...linesIn(c.hearing).map((h) => line(h, p)),
  ];
  return grid([half, half], [new TableRow({ cantSplit: true, children: [cell(left, half, { borders: { bottom: RULE, right: RULE } }), cell(right, half, { left: inch(0.2) })] })]);
}

const courtName = (c: Court, l: Layout) => linesIn(c.court).map((t) => line(t.toUpperCase(), { alignment: AlignmentType.CENTER, spacing: l.tight }, true));

/** Rule 2.111: the lawyer beside lines 1 to 7, the clerk's space across from it, the court on line 8. */
function californiaTop(c: Court, l: Layout): (Paragraph | Table)[] {
  const half = l.textWidth / 2;
  const counsel = counselLines(c).map((t) => line(t, { spacing: { line: SINGLE, lineRule: LineRuleType.EXACT } }));
  const court = courtName(c, l);
  return [
    grid([half, half], [new TableRow({ height: { value: COUNSEL_LINES * DOUBLE, rule: HeightRule.EXACT }, children: [cell(counsel, half), cell([new Paragraph({ children: [] })], half)] })]),
    ...court,
    ...Array.from({ length: Math.max(0, COURT_LINES - court.length) }, () => blank(l)),
  ];
}

const same = (a: string, b: string) => a.replace(/[*_.:\s]+/g, " ").trim().toLowerCase() === b.replace(/[*_.:\s]+/g, " ").trim().toLowerCase();

/** A table of plain columns. Lines between the rows would push California type off its numbers. */
function columns(rows: string[][], l: Layout, known: ReadonlySet<number>): Table {
  const n = Math.max(...rows.map((r) => r.length));
  const width = Math.floor(l.textWidth / n);
  const borders = l.numbered ? {} : { top: RULE, bottom: RULE, left: RULE, right: RULE };
  return grid(
    Array.from({ length: n }, () => width),
    rows.map((r, i) => new TableRow({ tableHeader: i === 0, cantSplit: true, children: Array.from({ length: n }, (_, k) => cell([new Paragraph({ spacing: l.tight, children: runs(r[k] ?? "", { bold: i === 0 }, known) })], width, { left: inch(0.08), borders })) })),
  );
}

function block(item: Line, l: Layout, known: ReadonlySet<number>): Paragraph[] {
  const text = { spacing: l.body, widowControl: !l.numbered };
  const close = { spacing: { ...l.tight, after: l.gap }, widowControl: !l.numbered };
  switch (item.kind) {
    case "blank":
    case "rule":
    case "row":
      return [];
    case "heading":
      return [new Paragraph({ ...text, keepNext: true, alignment: item.level <= 2 ? AlignmentType.CENTER : AlignmentType.LEFT, children: runs(item.level <= 2 ? item.text.toUpperCase() : item.text, { bold: true }, known) })];
    case "number":
      return [new Paragraph({ ...text, indent: { firstLine: INDENT }, tabStops: [{ type: TabStopType.LEFT, position: INDENT * 2 }], children: [plain(`${item.label}\t`), ...runs(item.text, {}, known)] })];
    case "bullet":
      return [new Paragraph({ ...close, indent: { left: INDENT * 2, hanging: INDENT / 2 }, tabStops: [{ type: TabStopType.LEFT, position: INDENT * 2 }], children: [plain("•\t"), ...runs(item.text, {}, known)] })];
    case "quote":
      return [new Paragraph({ ...close, indent: { left: INDENT * 2, right: INDENT * 2 }, children: runs(item.text, {}, known) })];
    case "text":
      return [new Paragraph({ ...text, indent: { firstLine: INDENT }, children: runs(item.text, {}, known) })];
  }
}

/** The draft itself, without a first heading that only repeats the title in the caption. */
function body(markdown: string, c: Court, l: Layout, known: ReadonlySet<number>): (Paragraph | Table)[] {
  const all = linesOf(markdown).filter((x) => x.kind !== "blank");
  const lines = all[0]?.kind === "heading" && same(all[0].text, c.title) ? all.slice(1) : all;
  const out: (Paragraph | Table)[] = [];
  for (let i = 0; i < lines.length; i++) {
    const rows: string[][] = [];
    for (let x = lines[i]; x?.kind === "row"; x = lines[++i]) rows.push(x.cells);
    if (rows.length) out.push(columns(rows, l, known), blank(l));
    if (lines[i]) out.push(...block(lines[i], l, known));
  }
  return out;
}

/** The date and signature are left blank for the lawyer. Federal rule 11(a) asks for the contact details. */
function signature(c: Court, l: Layout): Paragraph[] {
  const p = { spacing: l.tight, keepNext: true, keepLines: true };
  const at = { ...p, indent: { left: SIGN_INDENT } };
  const contact = l.numbered ? [] : [...(c.barNumber.trim() ? [`Bar No. ${c.barNumber.trim()}`] : []), ...linesIn(c.contact)];
  const last = c.client.trim() ? `Attorney for ${c.client.trim()}` : "";
  const lines = [SIGN_LINE, c.signer.trim(), ...contact, last].filter(Boolean);
  return [
    ...(l.numbered ? [] : [new Paragraph({ ...p, children: [] })]),
    line("Dated: ____________________", p),
    ...(l.numbered ? [] : [line("Respectfully submitted,", at)]),
    new Paragraph({ ...p, children: [] }),
    ...lines.map((t, i) => line(t, { ...at, keepNext: i < lines.length - 1 })),
  ];
}

/** The numbers 1 to 28 down the left of every page, on the same 24 point lines as the text. */
function lineNumbers(): Header {
  const frame = { type: "absolute" as const, position: { x: inch(0.75), y: inch(1) }, width: inch(0.5), height: NUMBERED_LINES * DOUBLE, anchor: { horizontal: FrameAnchorType.PAGE, vertical: FrameAnchorType.PAGE }, wrap: FrameWrap.AROUND };
  const numbers = Array.from({ length: NUMBERED_LINES }, (_, i) => new Paragraph({ frame, alignment: AlignmentType.RIGHT, spacing: CA_SPACING, children: [plain(String(i + 1))] }));
  return new Header({ children: [...numbers, new Paragraph({ children: [] })] });
}

const pageNumber = (o: IParagraphOptions = {}) => new Paragraph({ alignment: AlignmentType.CENTER, ...o, children: [new TextRun({ children: [PageNumber.CURRENT] })] });
const FOOTER_TITLE_CHARS = 90;
const short = (t: string) => (t.length > FOOTER_TITLE_CHARS ? `${t.slice(0, FOOTER_TITLE_CHARS - 3).trimEnd()}...` : t);

function page(c: Court, l: Layout): Pick<ISectionOptions, "properties" | "headers" | "footers"> {
  if (!l.numbered) return { properties: { page: { size: LETTER, margin: { top: inch(1), bottom: inch(1), left: inch(1), right: inch(1) } } }, footers: { default: new Footer({ children: [pageNumber()] }) } };
  const tight = { line: SINGLE, lineRule: LineRuleType.EXACT };
  return {
    // Exactly 28 lines fit between the top margin and the footer. The bottom margin gives up 1 point so rounding can't lose the last line.
    properties: {
      page: {
        size: LETTER,
        margin: { top: inch(1), bottom: LETTER.height - inch(1) - NUMBERED_LINES * DOUBLE - 20, left: inch(1.5), right: inch(0.5), header: inch(0.5), footer: inch(0.2) },
        borders: { pageBorders: { offsetFrom: PageBorderOffsetFrom.TEXT }, pageBorderLeft: { style: BorderStyle.DOUBLE, size: 4, color: "000000", space: 5 }, pageBorderRight: { style: BorderStyle.SINGLE, size: 4, color: "000000", space: 5 } },
      },
    },
    headers: { default: lineNumbers() },
    footers: {
      default: new Footer({
        children: [pageNumber({ spacing: tight }), new Paragraph({ alignment: AlignmentType.CENTER, spacing: tight, border: { top: { ...RULE, space: 1 } }, children: [new TextRun({ text: short(c.title.trim().toUpperCase()), size: FOOTER_SIZE })] })],
      }),
    },
  };
}

/** Build a court filing in Word from a Markdown draft, without the citation marks for `known` sources. */
export async function courtDocx(markdown: string, c: Court, known: ReadonlySet<number> = new Set()): Promise<Buffer> {
  const l = LAYOUTS[c.paper];
  const top = l.numbered ? californiaTop(c, l) : [...courtName(c, l), blank(l), blank(l)];
  const doc = new Document({
    title: c.title.trim(),
    creator: "Whitlock",
    styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
    sections: [{ ...page(c, l), children: [...top, caption(c, l), ...(l.numbered ? [] : [blank(l), blank(l)]), ...body(markdown, c, l, known), ...signature(c, l)] }],
  });
  return Packer.toBuffer(doc);
}

/** A draft as Word: a court filing when there are court details, or a plain document. */
export const draftDocx = (markdown: string, title: string, court: Court | null, known: ReadonlySet<number> = new Set()) => (court ? courtDocx(markdown, court, known) : markdownToDocx(markdown, title, known));
