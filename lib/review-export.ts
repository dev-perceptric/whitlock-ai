import "server-only";
import { withOrg } from "./db";
import { getReviewTable, toCsv } from "./review";
import { teamMembers, teamState } from "./review-team";
import { buildXlsx, XLSX_MIME } from "./xlsx";

// A review table as a file: CSV on one sheet, or Excel with the answers on one sheet and their sources on another.

type TableData = NonNullable<Awaited<ReturnType<typeof getReviewTable>>>;
type Cell = TableData["cells"][number];

const DOCUMENT_WIDTH = 34;
const ANSWER_WIDTH = 38;
const QUOTE_WIDTH = 60;
const SMALL_WIDTH = 16;
const LEAD = ["Document", "Document type", "Row status", "Reviewer"];

async function load(orgId: string, userId: string, tableId: string) {
  const data = await getReviewTable(orgId, userId, tableId);
  if (!data) return null;
  const team = await withOrg(orgId, async (db) => ({ members: await teamMembers(db, orgId, data.table.vault_id), state: await teamState(db, tableId) }));
  const names = new Map(team.members.map((m) => [m.id, m.name]));
  const reviewer = new Map(team.state.assignments.map((a) => [a.document_id, names.get(a.user_id) ?? ""]));
  const mark = new Map(data.rows.map((r) => [r.document_id, r.status]));
  const cells = new Map(data.cells.map((c) => [`${c.column_id}:${c.document_id}`, c]));
  return {
    data,
    lead: (d: TableData["documents"][number]) => [d.filename, d.doc_type, mark.get(d.id) ?? "", reviewer.get(d.id) ?? ""],
    cell: (columnId: string, documentId: string) => cells.get(`${columnId}:${documentId}`),
  };
}

function answerText(c: Cell | undefined): string {
  if (!c) return "";
  if (c.status === "error") return "Error";
  return `${c.found ? c.answer : "Not found"}${c.manual ? " (edited)" : ""}`;
}

export type ExportFile = { filename: string; type: string; body: Uint8Array };

export async function exportTable(orgId: string, userId: string, tableId: string, format: "csv" | "xlsx"): Promise<ExportFile | null> {
  const t = await load(orgId, userId, tableId);
  if (!t) return null;
  const { data, lead, cell } = t;
  const base = data.table.name.replace(/[^\w\- ]+/g, "").trim() || "review";
  if (format === "csv") {
    const header = [...LEAD, ...data.columns.flatMap((c) => [c.label, `${c.label} - quote`, `${c.label} - page`])];
    const rows = data.documents.map((d) => [
      ...lead(d),
      ...data.columns.flatMap((c) => {
        const x = cell(c.id, d.id);
        return [answerText(x), x?.quote ?? "", x?.page_no ? String(x.page_no) : ""];
      }),
    ]);
    // The mark at the start tells Excel the file is UTF-8.
    return { filename: `${base}.csv`, type: "text/csv; charset=utf-8", body: Buffer.from(`\uFEFF${toCsv([header, ...rows])}`) };
  }
  const sources = data.documents.flatMap((d) =>
    data.columns.flatMap((c) => {
      const x = cell(c.id, d.id);
      return x ? [[d.filename, c.label, c.question, answerText(x), x.quote, x.page_no ?? "", x.stale ? `Out of date. ${x.note}`.trim() : x.note]] : [];
    }),
  );
  const body = await buildXlsx([
    {
      name: "Review",
      frozenColumns: 1,
      widths: [DOCUMENT_WIDTH, SMALL_WIDTH, SMALL_WIDTH, SMALL_WIDTH, ...data.columns.map(() => ANSWER_WIDTH)],
      rows: [[...LEAD, ...data.columns.map((c) => c.label)], ...data.documents.map((d) => [...lead(d), ...data.columns.map((c) => answerText(cell(c.id, d.id)))])],
    },
    {
      name: "Sources",
      widths: [DOCUMENT_WIDTH, SMALL_WIDTH, ANSWER_WIDTH, ANSWER_WIDTH, QUOTE_WIDTH, SMALL_WIDTH, ANSWER_WIDTH],
      rows: [["Document", "Column", "Question", "Answer", "Quote", "Page", "Note"], ...sources],
    },
  ]);
  return { filename: `${base}.xlsx`, type: XLSX_MIME, body: new Uint8Array(body) };
}
