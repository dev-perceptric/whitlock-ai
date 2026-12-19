import { getReviewTable, toCsv } from "@/lib/review";
import { HttpError, route } from "@/lib/http";

export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const data = await getReviewTable(ctx.org.id, ctx.user.id, id);
  if (!data) throw new HttpError(404, "Table not found.");
  const cell = new Map(data.cells.map((c) => [`${c.column_id}:${c.document_id}`, c]));
  const mark = new Map(data.rows.map((r) => [r.document_id, r.status]));
  const header = ["Document", "Document type", "Row status"];
  for (const col of data.columns) header.push(col.label, `${col.label} - quote`, `${col.label} - page`);
  const rows = [header];
  for (const doc of data.documents) {
    const row = [doc.filename, doc.doc_type, mark.get(doc.id) ?? ""];
    for (const col of data.columns) {
      const c = cell.get(`${col.id}:${doc.id}`);
      if (!c) row.push("", "", "");
      else if (c.status === "error") row.push("Error", "", "");
      else row.push(c.found ? c.answer : "Not found", c.quote, c.page_no ? String(c.page_no) : "");
    }
    rows.push(row);
  }
  const filename = `${data.table.name.replace(/[^\w\- ]+/g, "").trim() || "review"}.csv`;
  return new Response("\uFEFF" + toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
});
