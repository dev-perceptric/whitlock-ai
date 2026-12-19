import { isUuid, withOrg } from "@/lib/db";
import { json, notFound, route } from "@/lib/http";

/** Delete one of my notes. */
export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Note");
  const r = await withOrg(ctx.org.id, (db) => db.query("DELETE FROM memories WHERE id = $1 AND user_id = $2", [id, ctx.user.id]));
  if (!r.rowCount) throw notFound("Note");
  return json({ ok: true });
});
