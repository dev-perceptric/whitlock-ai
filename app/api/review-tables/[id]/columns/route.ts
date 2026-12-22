import { requireTable } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { addColumns, columnInput } from "@/lib/review-columns";
import { getColumnSet } from "@/lib/library";
import { HttpError, json, readJson, route } from "@/lib/http";

const MAX_COLUMNS = 20;

/** Add one column ({label, question, kind, options}) or a preset set of columns ({preset}). */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Table not found.");
  const body = await readJson(req);
  const preset = typeof body.preset === "string" ? body.preset : null;
  const single = preset ? null : columnInput(body);
  const ids = await withOrg(ctx.org.id, async (db) => {
    await requireTable(db, ctx.user.id, id, "edit");
    const set = preset && isUuid(preset) ? await getColumnSet(db, preset) : null;
    if (preset && !set) throw new HttpError(400, "Unknown column set.");
    const columns = set ? set.columns : single ? [single] : [];
    const { n, pos } = (
      await db.query<{ n: number; pos: number }>("SELECT count(*)::int AS n, COALESCE(max(position), 0)::int AS pos FROM review_columns WHERE table_id = $1", [id])
    ).rows[0];
    if (n + columns.length > MAX_COLUMNS) throw new HttpError(400, `A table can have at most ${MAX_COLUMNS} columns.`);
    return addColumns(db, ctx.org.id, id, columns, pos);
  });
  return json({ id: ids[0], ids });
});
