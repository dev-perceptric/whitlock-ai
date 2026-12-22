import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { requireColumn, updateColumn } from "@/lib/review-columns";

/** Change a column's name, question, format or choices. Its answers stay and are marked out of date when they need a new read. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  return json(await withOrg(ctx.org.id, (db) => updateColumn(db, ctx.org.id, ctx.user.id, id, body)));
});

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, async (db) => {
    await requireColumn(db, ctx.user.id, id);
    await db.query("DELETE FROM review_columns WHERE id = $1", [id]);
  });
  return json({ ok: true });
});
