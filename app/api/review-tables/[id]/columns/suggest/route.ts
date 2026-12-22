import { requireTable } from "@/lib/access";
import { withOrg } from "@/lib/db";
import { suggestColumn } from "@/lib/column-suggest";
import { json, readJson, route, str } from "@/lib/http";

const LABEL_MAX = 60;

/** Suggest a question, answer format and choices from a column's name. Nothing is saved. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const label = str((await readJson(req)).label, "Column name", LABEL_MAX);
  await withOrg(ctx.org.id, (db) => requireTable(db, ctx.user.id, id, "edit"));
  return json(await suggestColumn(label));
});
