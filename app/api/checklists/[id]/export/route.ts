import { audit } from "@/lib/audit";
import { checklistRows, getChecklist } from "@/lib/checklist";
import { withOrg } from "@/lib/db";
import { safeFilename } from "@/lib/docx";
import { fileResponse, route } from "@/lib/http";
import { toCsv } from "@/lib/review";

const CSV_BOM = "\uFEFF";

/** The checklist as a spreadsheet (CSV). */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const c = await withOrg(ctx.org.id, async (db) => {
    const list = await getChecklist(db, ctx.user.id, id);
    await audit(db, ctx.org.id, ctx.user.id, "checklist.exported", list.title, { checklistId: id });
    return list;
  });
  return fileResponse(Buffer.from(CSV_BOM + toCsv(checklistRows(c)), "utf8"), safeFilename(c.title, ".csv"), "text/csv; charset=utf-8");
});
