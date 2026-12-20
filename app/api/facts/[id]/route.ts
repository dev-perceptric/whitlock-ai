import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError, json, readJson, route } from "@/lib/http";

/** Mark a fact as checked (or flag it again). */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson<{ needs_review?: unknown }>(req);
  if (typeof body.needs_review !== "boolean") throw new HttpError(400, "needs_review must be true or false.");
  if (!isUuid(id)) throw new HttpError(404, "Fact not found.");
  await withOrg(ctx.org.id, async (db) => {
    const r = await db.query("UPDATE matter_facts SET needs_review = $2 WHERE id = $1", [id, body.needs_review]);
    if (!r.rowCount) throw new HttpError(404, "Fact not found.");
  });
  return json({ ok: true });
});

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Fact not found.");
  await withOrg(ctx.org.id, async (db) => {
    const r = await db.query<{ summary: string; matter_id: string }>(
      "DELETE FROM matter_facts WHERE id = $1 RETURNING summary, matter_id",
      [id],
    );
    if (!r.rowCount) throw new HttpError(404, "Fact not found.");
    await audit(db, ctx.org.id, ctx.user.id, "fact.deleted", r.rows[0].summary.slice(0, 120), { matterId: r.rows[0].matter_id });
  });
  return json({ ok: true });
});
