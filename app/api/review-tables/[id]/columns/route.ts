import { isUuid, withOrg } from "@/lib/db";
import { HttpError, json, readJson, route, str } from "@/lib/http";

const MAX_COLUMNS = 20;

export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Table not found.");
  const body = await readJson(req);
  const label = str(body.label, "Column name", 60);
  const question = str(body.question, "Question", 1000);
  const columnId = await withOrg(ctx.org.id, async (db) => {
    const t = await db.query("SELECT 1 FROM review_tables WHERE id = $1", [id]);
    if (!t.rows.length) throw new HttpError(404, "Table not found.");
    const count = await db.query<{ n: number; pos: number }>(
      "SELECT count(*)::int AS n, COALESCE(max(position), 0)::int AS pos FROM review_columns WHERE table_id = $1",
      [id],
    );
    const row = count.rows[0];
    if (row.n >= MAX_COLUMNS) throw new HttpError(400, `A table can have at most ${MAX_COLUMNS} columns.`);
    const r = await db.query<{ id: string }>(
      "INSERT INTO review_columns (org_id, table_id, label, question, position) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [ctx.org.id, id, label, question, row.pos + 1],
    );
    return r.rows[0].id;
  });
  return json({ id: columnId });
});
