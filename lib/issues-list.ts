import "server-only";
import { AlignmentType, Document, Footer, Header, Packer, PageNumber, PageOrientation, Paragraph, Table, TableCell, TableRow, TextRun, WidthType, convertInchesToTwip } from "docx";
import type { Issue } from "./full-review";

// A full review as a Word issues list, for the client or the other side:
// clause, issue, our position and proposed wording, with the firm's name at the top of each page.

const FONT = "Calibri";
const SIZE = 20; // 10 pt
const TITLE_SIZE = 28;
const MARGIN_IN = 0.75;
const FULL = 100;
/** Column widths, in percent of the page. */
const CLAUSE_PCT = 16;
const ISSUE_PCT = 32;
const POSITION_PCT = 24;
const WORDING_PCT = 28;
const COLUMNS = [
  { title: "Clause", width: CLAUSE_PCT },
  { title: "Issue", width: ISSUE_PCT },
  { title: "Our position", width: POSITION_PCT },
  { title: "Proposed wording", width: WORDING_PCT },
];
const SEVERITY_WORD: Record<string, string> = { high: "High", medium: "Medium", low: "Low" };

const text = (s: string, bold = false) => new Paragraph({ children: [new TextRun({ text: s, bold, font: FONT, size: SIZE })] });

function cell(lines: string[], width: number, bold = false): TableCell {
  const kept = lines.filter(Boolean);
  return new TableCell({
    width: { size: width, type: WidthType.PERCENTAGE },
    children: kept.length ? kept.map((l) => text(l, bold)) : [text("")],
  });
}

function row(issue: Issue): TableRow {
  const wording = issue.edit ? issue.edit.replace || "(delete)" : "";
  return new TableRow({
    cantSplit: true,
    children: [
      cell([issue.title, `${SEVERITY_WORD[issue.severity]} priority`], CLAUSE_PCT),
      cell([issue.reason, issue.quote && `“${issue.quote}”`], ISSUE_PCT),
      cell([issue.position], POSITION_PCT),
      cell([wording], WORDING_PCT),
    ],
  });
}

export async function issuesListDocx(firm: string, filename: string, made: Date, issues: Issue[]): Promise<Buffer> {
  const header = new TableRow({ tableHeader: true, children: COLUMNS.map((c) => cell([c.title], c.width, true)) });
  const doc = new Document({
    title: `Issues list: ${filename}`,
    creator: firm,
    styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
    sections: [
      {
        properties: {
          page: {
            size: { orientation: PageOrientation.LANDSCAPE },
            margin: { top: convertInchesToTwip(MARGIN_IN), bottom: convertInchesToTwip(MARGIN_IN), left: convertInchesToTwip(MARGIN_IN), right: convertInchesToTwip(MARGIN_IN) },
          },
        },
        headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: firm, bold: true, font: FONT, size: SIZE })] })] }) },
        footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: SIZE })] })] }) },
        children: [
          new Paragraph({ children: [new TextRun({ text: `Issues list: ${filename}`, bold: true, font: FONT, size: TITLE_SIZE })] }),
          text(`Prepared ${made.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}. ${issues.length} ${issues.length === 1 ? "issue" : "issues"}.`),
          text(""),
          new Table({ width: { size: FULL, type: WidthType.PERCENTAGE }, rows: [header, ...issues.map(row)] }),
        ],
      },
    ],
  });
  return Packer.toBuffer(doc);
}
