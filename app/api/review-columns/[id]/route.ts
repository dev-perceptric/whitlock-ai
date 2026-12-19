import { isUuid, withOrg } from "@/lib/db";
import { HttpError, json, route } from "@/lib/http";

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Column not found.");
  const n = await withOrg(ctx.org.id, async (db) => (await db.query("DELETE FROM review_columns WHERE id = $1", [id])).rowCount);
  if (!n) throw new HttpError(404, "Column not found.");
  return json({ ok: true });
});
