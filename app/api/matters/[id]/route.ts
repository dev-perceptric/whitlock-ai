import { sideInput } from "@/lib/firm-profile";
import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { json, readJson, route } from "@/lib/http";
import { matterInput, requireLead } from "@/lib/matters";

/** Rename a matter, or close and reopen it. Leads and firm admins only. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  await withOrg(ctx.org.id, async (db) => {
    const m = await requireLead(db, ctx.user.id, ctx.role, id);
    if (body.status === "open" || body.status === "closed") {
      await db.query(
        "UPDATE matters SET status = $2, closed_at = CASE WHEN $2 = 'closed' THEN now() ELSE NULL END WHERE id = $1",
        [id, body.status],
      );
      await audit(db, ctx.org.id, ctx.user.id, body.status === "closed" ? "matter.closed" : "matter.reopened", m.name, { matterId: id });
    }
    if (typeof body.client_side === "string") {
      const side = sideInput(body.client_side);
      await db.query("UPDATE matters SET client_side = $2 WHERE id = $1", [id, side]);
      await audit(db, ctx.org.id, ctx.user.id, "matter.side_set", m.name, { matterId: id, side });
    }
    if (typeof body.name === "string") {
      // A field left out keeps its value.
      const input = matterInput({ number: m.number, client: m.client, ...body });
      await db.query("UPDATE matters SET number = $2, name = $3, client = $4 WHERE id = $1", [id, input.number, input.name, input.client]);
      await audit(db, ctx.org.id, ctx.user.id, "matter.updated", input.name, { matterId: id });
    }
  });
  return json({ ok: true });
});
