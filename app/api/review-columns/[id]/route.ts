import { requireDoc, requireFolder, requireTable, requireVault } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { HttpError, json, route } from "@/lib/http";

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Column not found.");
  const n = await withOrg(ctx.org.id, async (db) => {
    const c = await db.query<{ table_id: string }>("SELECT table_id FROM review_columns WHERE id = $1", [id]);
    if (!c.rows.length) return 0;
    await requireTable(db, ctx.user.id, c.rows[0].table_id, "edit");
    return (await db.query("DELETE FROM review_columns WHERE id = $1", [id])).rowCount;
  });
  if (!n) throw new HttpError(404, "Column not found.");
  return json({ ok: true });
});
