import "server-only";
import { AlignmentType, Document, Footer, HeadingLevel, Packer, PageNumber, PageOrientation, Paragraph, Table, TableCell, TableRow, TextRun, WidthType, convertInchesToTwip } from "docx";

// Turn a Markdown draft into a Word file. Covers what drafts use: headings,
// paragraphs, bullet and numbered lists, quotes, simple tables (as tabbed
// lines), **bold** and *italic*. Citation marks like [3] are dropped.

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export { DOCX_MIME };

const FONT = "Times New Roman";
const SIZE_HALF_POINTS = 24; // 12 pt
const H1_HALF_POINTS = 32;
const H2_HALF_POINTS = 28;
const H3_HALF_POINTS = 24;
const HEADING_SIZES = [H1_HALF_POINTS, H2_HALF_POINTS, H3_HALF_POINTS];
const RULE_EIGHTHS_PT = 6;
const BOLD_MARK = "**";
const ITALIC_MARKS = ["*", "_"];
const LIST_INDENT_IN = 0.5;
const HANGING_IN = 0.25;
const QUOTE_INDENT_IN = 0.5;
const MARGIN_IN = 1;
const AFTER_TWIPS = 160;
const LINE_240THS = 276; // 1.15 line spacing
const PERCENT = 100;
const CELL_MARGINS = { top: 60, bottom: 60, left: 100, right: 100 };

export type Line =
  | { kind: "heading"; level: number; text: string }
  | { kind: "bullet"; text: string }
  | { kind: "number"; label: string; text: string }
  | { kind: "quote"; text: string }
  | { kind: "row"; cells: string[] }
  | { kind: "rule" }
  | { kind: "blank" }
  | { kind: "text"; text: string };

// A heading. In "## 2. Term" it captures "##" and "2. Term"; rejects "#hashtag".
// Test: https://regex101.com/?flavor=javascript&regex=%5E%28%23%7B1%2C6%7D%29%5Cs%2B%28.%2A%29%24&testString=%23%23%202.%20Term%0A%23hashtag
const HEADING_RE = /^(#{1,6})\s+(.*)$/;
// A bullet item. In "- Parties" it captures "Parties"; rejects "-5 days".
// Test: https://regex101.com/?flavor=javascript&regex=%5E%5Cs%2A%5B-%2A%E2%80%A2%5D%5Cs%2B%28.%2A%29%24&testString=-%20Parties%0A-5%20days
const BULLET_RE = /^\s*[-*•]\s+(.*)$/;
// A numbered item. In "3. Term" it captures "3." and "Term"; also "(a) Notice" → "(a)" and "Notice"; rejects "3.5 percent".
// Test: https://regex101.com/?flavor=javascript&regex=%5E%5Cs%2A%28%5Cd%2B%5B.%29%5D%7C%5C%28%5Ba-z%5Cd%5D%2B%5C%29%29%5Cs%2B%28.%2A%29%24&testString=3.%20Term%0A%28a%29%20Notice%0A3.5%20percent
const NUMBER_RE = /^\s*(\d+[.)]|\([a-z\d]+\))\s+(.*)$/;
// A quote line. In "> Note" it captures "Note"; rejects "a > b".
// Test: https://regex101.com/?flavor=javascript&regex=%5E%5Cs%2A%3E%5Cs%3F%28.%2A%29%24&testString=%3E%20Note%0Aa%20%3E%20b
const QUOTE_RE = /^\s*>\s?(.*)$/;
// A table row. Matches "| a | b |"; rejects "a | b".
// Test: https://regex101.com/?flavor=javascript&regex=%5E%5Cs%2A%5C%7C.%2A%5C%7C%5Cs%2A%24&testString=%7C%20a%20%7C%20b%20%7C%0Aa%20%7C%20b
const ROW_RE = /^\s*\|.*\|\s*$/;
// A table divider row. Matches "|---|:--:|"; rejects "| a |".
// Test: https://regex101.com/?flavor=javascript&regex=%5E%5Cs%2A%5C%7C%3F%5B%5Cs%3A-%5D%2B%5C%7C%5B%5Cs%7C%3A-%5D%2A%24&testString=%7C---%7C%3A--%3A%7C%0A%7C%20a%20%7C
const DIVIDER_RE = /^\s*\|?[\s:-]+\|[\s|:-]*$/;
// A horizontal rule. Matches "---" and "***"; rejects "--".
// Test: https://regex101.com/?flavor=javascript&regex=%5E%5Cs%2A%28-%7B3%2C%7D%7C%5C%2A%7B3%2C%7D%7C_%7B3%2C%7D%29%5Cs%2A%24&testString=---%0A%2A%2A%2A%0A--
const RULE_RE = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;
// A citation mark and the space before it. In "the term [2][3]." it matches " [2]" and "[3]"; rejects "[a]".
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%5Cs%3F%5C%5B%5Cd%7B1%2C3%7D%5C%5D&testString=the%20term%20%5B2%5D%5B3%5D.%20%5Ba%5D
const CITE_RE = /\s?\[\d{1,3}\]/g;
// The same mark on its own, kept when splitting. "term [2]." splits into "term ", "[2]", "."; "[a]" stays whole.
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%28%5C%5B%5Cd%7B1%2C3%7D%5C%5D%29&testString=term%20%5B2%5D.%20%5Ba%5D
const CITE_SPLIT_RE = /(\[\d{1,3}\])/;
// Text that is only a citation mark. Matches "[2]"; rejects "term [2]".
// Test: https://regex101.com/?flavor=javascript&regex=%5E%5C%5B%5Cd%7B1%2C3%7D%5C%5D%24&testString=%5B2%5D
const CITE_ONLY_RE = /^\[\d{1,3}\]$/;
// Bold or italic spans. "**Term** and *note*" splits into "**Term**", " and ", "*note*"; plain "a * b" stays whole.
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%28%5C%2A%5C%2A%5B%5E%2A%5D%2B%5C%2A%5C%2A%7C%5C%2A%5B%5E%2A%5Cs%5D%5B%5E%2A%5D%2A%5C%2A%7C_%5B%5E_%5Cs%5D%5B%5E_%5D%2A_%29&testString=%2A%2ATerm%2A%2A%20and%20%2Anote%2A%20but%20a%20%2A%20b
const EMPHASIS_RE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;
// Windows line endings. Matches "\r\n"; rejects "\n".
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%5Cr%5Cn&testString=a%0D%0Ab
const CRLF_RE = /\r\n/g;

function classify(line: string): Line {
  if (!line.trim()) return { kind: "blank" };
  if (DIVIDER_RE.test(line)) return { kind: "blank" };
  if (RULE_RE.test(line)) return { kind: "rule" };
  const h = HEADING_RE.exec(line);
  if (h) return { kind: "heading", level: h[1].length, text: h[2] };
  if (ROW_RE.test(line)) return { kind: "row", cells: line.trim().slice(1, -1).split("|").map((c) => c.trim()) };
  const b = BULLET_RE.exec(line);
  if (b) return { kind: "bullet", text: b[1] };
  const n = NUMBER_RE.exec(line);
  if (n) return { kind: "number", label: n[1], text: n[2] };
  const q = QUOTE_RE.exec(line);
  if (q) return { kind: "quote", text: q[1] };
  return { kind: "text", text: line.trim() };
}

type RunStyle = { bold?: boolean; italics?: boolean };

/** Text runs with citation marks like [3] raised. */
function citedRuns(text: string, style: RunStyle): TextRun[] {
  return text
    .split(CITE_SPLIT_RE)
    .filter(Boolean)
    .map((part) => new TextRun({ text: part, ...style, superScript: CITE_ONLY_RE.test(part) || undefined }));
}

/** Text with its bold and italic marks applied. Citation marks are dropped, unless "cited" asks to keep them, raised. */
export function runs(text: string, base: RunStyle = {}, cited = false): TextRun[] {
  const make = (t: string, style: RunStyle) => (cited ? citedRuns(t, style) : [new TextRun({ text: t, ...style })]);
  return (cited ? text : text.replace(CITE_RE, ""))
    .split(EMPHASIS_RE)
    .filter(Boolean)
    .flatMap((part) => {
      const bold = part.length > BOLD_MARK.length * 2 && part.startsWith(BOLD_MARK) && part.endsWith(BOLD_MARK);
      if (bold) return runs(part.slice(BOLD_MARK.length, -BOLD_MARK.length), { bold: true, italics: base.italics }, cited);
      const italic = ITALIC_MARKS.some((m) => part.length > m.length * 2 && part.startsWith(m) && part.endsWith(m));
      if (italic) return runs(part.slice(1, -1), { italics: true, bold: base.bold }, cited);
      return make(part, base);
    });
}

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];

const SPACING = { after: AFTER_TWIPS, line: LINE_240THS };

type LineOf<TKind extends Line["kind"]> = Extract<Line, { kind: TKind }>;
const PARAGRAPH_BUILDERS: { [TKind in Line["kind"]]: (line: LineOf<TKind>, cited: boolean) => Paragraph | null } = {
  blank: () => null,
  rule: () => new Paragraph({ children: [], border: { bottom: { style: "single", size: RULE_EIGHTHS_PT, color: "999999", space: 1 } }, spacing: SPACING }),
  heading: (line, cited) => {
    const level = Math.min(line.level, HEADINGS.length);
    return new Paragraph({
      heading: HEADINGS[level - 1],
      alignment: level === 1 ? AlignmentType.CENTER : AlignmentType.LEFT,
      spacing: { before: AFTER_TWIPS, after: AFTER_TWIPS },
      children: runs(line.text, { bold: true }, cited),
    });
  },
  bullet: (line, cited) => new Paragraph({ bullet: { level: 0 }, spacing: SPACING, children: runs(line.text, {}, cited) }),
  number: (line, cited) =>
    new Paragraph({
      indent: { left: convertInchesToTwip(LIST_INDENT_IN), hanging: convertInchesToTwip(HANGING_IN) },
      spacing: SPACING,
      children: [new TextRun({ text: `${line.label}\t` }), ...runs(line.text, {}, cited)],
    }),
  quote: (line, cited) => new Paragraph({ indent: { left: convertInchesToTwip(QUOTE_INDENT_IN) }, spacing: SPACING, children: runs(line.text, { italics: true }, cited) }),
  row: (line, cited) => new Paragraph({ spacing: SPACING, children: runs(line.cells.join("\t"), {}, cited) }),
  text: (line, cited) => new Paragraph({ spacing: SPACING, alignment: AlignmentType.JUSTIFIED, children: runs(line.text, {}, cited) }),
};

function toParagraph(line: Line, cited = false): Paragraph | null {
  // The table is keyed by kind, so the builder always matches the line's type.
  const build = PARAGRAPH_BUILDERS[line.kind] as (l: Line, cited: boolean) => Paragraph | null;
  return build(line, cited);
}

export const linesOf = (markdown: string) => markdown.replace(CRLF_RE, "\n").split("\n").map(classify);

/** Build a .docx from Markdown. */
export async function markdownToDocx(markdown: string, title: string): Promise<Buffer> {
  return pagesToDocx(
    linesOf(markdown)
      .map((line) => toParagraph(line))
      .filter((p) => p !== null),
    title,
  );
}

/** A real Word table from Markdown table rows. The first row is the header. */
function gridTable(rows: string[][], cited: boolean): Table {
  const columns = Math.max(...rows.map((r) => r.length));
  const width = { size: PERCENT / columns, type: WidthType.PERCENTAGE };
  return new Table({
    width: { size: PERCENT, type: WidthType.PERCENTAGE },
    rows: rows.map(
      (r, i) =>
        new TableRow({
          tableHeader: i === 0,
          cantSplit: true,
          children: Array.from({ length: columns }, (_, c) => new TableCell({ width, margins: CELL_MARGINS, children: [new Paragraph({ children: runs(r[c] ?? "", { bold: i === 0 }, cited) })] })),
        }),
    ),
  });
}

/** Markdown as Word blocks with real tables. "cited" keeps citation marks, raised above the line. */
export function markdownBlocks(markdown: string, cited: boolean): (Paragraph | Table)[] {
  const groups = linesOf(markdown).reduce<(Line | string[][])[]>((all, line) => {
    const last = all[all.length - 1];
    if (line.kind !== "row") return line.kind === "blank" && Array.isArray(last) ? all : [...all, line];
    return Array.isArray(last) ? [...all.slice(0, -1), [...last, line.cells]] : [...all, [line.cells]];
  }, []);
  // A blank paragraph after a table keeps the next line off its border.
  return groups.flatMap((g) => (Array.isArray(g) ? [gridTable(g, cited), new Paragraph({ children: [] })] : (toParagraph(g, cited) ?? [])));
}

/** A portrait Word file with page numbers. */
export async function pagesToDocx(blocks: (Paragraph | Table)[], title: string): Promise<Buffer> {
  const doc = new Document({
    title,
    creator: "Whitlock",
    styles: {
      default: { document: { run: { font: FONT, size: SIZE_HALF_POINTS } } },
      paragraphStyles: HEADING_SIZES.map((size, i) => ({
        id: `Heading${i + 1}`,
        name: `Heading ${i + 1}`,
        basedOn: "Normal",
        next: "Normal",
        quickFormat: true,
        run: { font: FONT, size, bold: true, color: "000000" },
      })),
    },
    sections: [
      {
        properties: { page: { margin: { top: convertInchesToTwip(MARGIN_IN), bottom: convertInchesToTwip(MARGIN_IN), left: convertInchesToTwip(MARGIN_IN), right: convertInchesToTwip(MARGIN_IN) } } },
        footers: {
          default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })] }),
        },
        children: blocks.length ? blocks : [new Paragraph({ children: [] })],
      },
    ],
  });
  return Packer.toBuffer(doc);
}

const TABLE_HALF_POINTS = 20; // 10 pt
const SMALL_HALF_POINTS = 18; // 9 pt

export type DocTable = { title: string; subtitle: string; headers: string[]; widths: number[]; rows: { cells: string[]; notes?: string[] }[] };

function cell(text: string, width: number, opts: { bold?: boolean; notes?: string } = {}): TableCell {
  const lines = [new Paragraph({ children: [new TextRun({ text, bold: opts.bold, size: TABLE_HALF_POINTS })] })];
  const notes = opts.notes ? [new Paragraph({ children: [new TextRun({ text: opts.notes, italics: true, size: SMALL_HALF_POINTS, color: "555555" })] })] : [];
  return new TableCell({ width: { size: width, type: WidthType.PERCENTAGE }, children: [...lines, ...notes] });
}

/** A landscape Word file holding one table, like a chronology: a header row, then one row per item. */
export async function tableToDocx(t: DocTable): Promise<Buffer> {
  const header = new TableRow({ tableHeader: true, children: t.headers.map((h, i) => cell(h, t.widths[i], { bold: true })) });
  const rows = t.rows.map((r) => new TableRow({ cantSplit: true, children: r.cells.map((c, i) => cell(c, t.widths[i], { notes: r.notes?.[i] })) }));
  const doc = new Document({
    title: t.title,
    creator: "Whitlock",
    styles: { default: { document: { run: { font: FONT, size: SIZE_HALF_POINTS } } } },
    sections: [
      {
        properties: {
          page: {
            size: { orientation: PageOrientation.LANDSCAPE },
            margin: { top: convertInchesToTwip(MARGIN_IN), bottom: convertInchesToTwip(MARGIN_IN), left: convertInchesToTwip(MARGIN_IN), right: convertInchesToTwip(MARGIN_IN) },
          },
        },
        footers: {
          default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })] }),
        },
        children: [
          new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: t.title, bold: true, size: H1_HALF_POINTS })] }),
          new Paragraph({ spacing: { after: AFTER_TWIPS }, children: [new TextRun({ text: t.subtitle, italics: true })] }),
          new Table({ width: { size: PERCENT, type: WidthType.PERCENTAGE }, rows: [header, ...rows] }),
        ],
      },
    ],
  });
  return Packer.toBuffer(doc);
}

/** Plain text (one paragraph per line) to .docx, for redlining files that are not Word files. */
export async function textToDocx(pages: string[], title: string): Promise<Buffer> {
  const body = pages.join("\n\n");
  const doc = new Document({
    title,
    creator: "Whitlock",
    styles: { default: { document: { run: { font: FONT, size: SIZE_HALF_POINTS } } } },
    sections: [
      {
        children: body
          .split("\n")
          .filter((l) => l.trim())
          .map((l) => new Paragraph({ spacing: { after: AFTER_TWIPS }, children: [new TextRun({ text: l.trim() })] })),
      },
    ],
  });
  return Packer.toBuffer(doc);
}

// Characters a Windows or Mac file name cannot hold. Matches "/" in "a/b"; rejects "a-b".
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%5B%5C%5C%2F%3A%2A%3F%22%3C%3E%7C%5Cx00-%5Cx1f%5D&testString=a%2Fb%20a-b
const BAD_FILENAME_RE = /[\\/:*?"<>|\x00-\x1f]/g;
const MAX_FILENAME_CHARS = 120;

export function safeFilename(name: string, ext: string): string {
  const base = name.replace(BAD_FILENAME_RE, " ").trim().slice(0, MAX_FILENAME_CHARS) || "Draft";
  return base.toLowerCase().endsWith(ext) ? base : `${base}${ext}`;
}
