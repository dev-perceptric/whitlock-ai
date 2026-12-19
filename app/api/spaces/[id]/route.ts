import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { canLead } from "@/lib/matters";
import { logActivity, requireOpenSpace, requireSpace, spaceInput } from "@/lib/spaces";
import { FORBIDDEN, HttpError, json, readJson, route } from "@/lib/http";

/** Rename the Space or change its description. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const input = spaceInput(await readJson(req));
  await withOrg(ctx.org.id, async (db) => {
    await requireOpenSpace(db, ctx.user.id, id);
    await db.query("UPDATE spaces SET name = $2, description = $3 WHERE id = $1", [id, input.name, input.description]);
    await logActivity(db, ctx.org.id, id, { userId: ctx.user.id }, "space.renamed", input.name);
  });
  return json({ ok: true });
});

/** Delete the Space. Matter leads and firm admins only. Guests lose access at once. */
export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, async (db) => {
    const space = await requireSpace(db, ctx.user.id, id);
    if (!(await canLead(db, ctx.user.id, ctx.role, space.matter_id))) throw new HttpError(FORBIDDEN, "Only matter leads and firm admins can delete a Space.");
    await db.query("DELETE FROM spaces WHERE id = $1", [id]);
    await audit(db, ctx.org.id, ctx.user.id, "space.deleted", space.name, { spaceId: id, matterId: space.matter_id });
  });
  return json({ ok: true });
});
