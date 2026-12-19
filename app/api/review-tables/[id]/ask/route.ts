import { getReviewTable } from "@/lib/review";
import { askTable } from "@/lib/review-ask";
import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError, json, notFound, readJson, route } from "@/lib/http";

const MAX_QUESTION = 2000;
const BAD_REQUEST = 400;

/** Answer a question from the table's cells. Each cited [n] points at one cell. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) throw new HttpError(BAD_REQUEST, "Ask a question first.");
  if (question.length > MAX_QUESTION) throw new HttpError(BAD_REQUEST, "That question is too long.");
  const data = await getReviewTable(ctx.org.id, ctx.user.id, id, "see");
  if (!data) throw notFound("Table");
  const label = new Map(data.columns.map((c) => [c.id, c.label]));
  const filename = new Map(data.documents.map((d) => [d.id, d.filename]));
  const cells = data.cells
    .filter((c) => c.status === "done" && !c.stale && label.has(c.column_id) && filename.has(c.document_id))
    .map((c) => ({
      columnId: c.column_id,
      documentId: c.document_id,
      label: label.get(c.column_id) ?? "",
      filename: filename.get(c.document_id) ?? "",
      answer: c.answer,
      quote: c.quote,
      page: c.page_no,
      found: c.found,
    }));
  const result = await askTable(data.table.name, question, cells);
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "review.asked", data.table.name, { tableId: id }));
  return json(result);
});
