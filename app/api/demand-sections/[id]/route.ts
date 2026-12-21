import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError, json, readJson, route, str } from "@/lib/http";

/** Save a lawyer's edits to a section, or approve it. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  if (!isUuid(id)) throw new HttpError(404, "Section not found.");
  const sets: string[] = [];
  const vals: unknown[] = [id];
  if ("body" in body) {
    vals.push(str(body.body, "Section text", 50_000, false));
    sets.push(`body = $${vals.length}`);
  }
  if ("status" in body) {
    if (body.status !== "draft" && body.status !== "approved") throw new HttpError(400, "Status must be draft or approved.");
    vals.push(body.status);
    sets.push(`status = $${vals.length}`);
  } else if ("body" in body) {
    sets.push("status = CASE WHEN status = 'empty' THEN 'draft' ELSE status END");
  }
  if (!sets.length) throw new HttpError(400, "Nothing to update.");
  await withOrg(ctx.org.id, async (db) => {
    const r = await db.query<{ title: string; matter_id: string }>(
      `UPDATE demand_sections SET ${sets.join(", ")}, updated_at = now() WHERE id = $1
       RETURNING title, (SELECT matter_id FROM demands d WHERE d.id = demand_id) AS matter_id`,
      vals,
    );
    if (!r.rowCount) throw new HttpError(404, "Section not found.");
    if (body.status === "approved") await audit(db, ctx.org.id, ctx.user.id, "demand.approved", r.rows[0].title, { sectionId: id, matterId: r.rows[0].matter_id });
  });
  return json({ ok: true });
});
