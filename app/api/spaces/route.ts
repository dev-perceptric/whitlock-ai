import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireMatter } from "@/lib/access";
import { requireOpenMatter } from "@/lib/matters";
import { listSpaces, logActivity, spaceInput } from "@/lib/spaces";
import { json, readJson, route } from "@/lib/http";

/** Spaces of a matter (?matterId=...), for the "Add to Space" picker. */
export const GET = route(async (req, ctx) => {
  const matterId = new URL(req.url).searchParams.get("matterId") ?? "";
  const spaces = await withOrg(ctx.org.id, async (db) => {
    await requireMatter(db, ctx.user.id, matterId);
    return listSpaces(db, matterId);
  });
  return json({ spaces: spaces.map((s) => ({ id: s.id, name: s.name })) });
});

/** Open a Space for a matter. */
export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const input = spaceInput(body);
  const matterId = String(body.matterId ?? "");
  const id = await withOrg(ctx.org.id, async (db) => {
    await requireOpenMatter(db, ctx.user.id, matterId);
    const r = await db.query<{ id: string }>(
      "INSERT INTO spaces (org_id, matter_id, name, description, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [ctx.org.id, matterId, input.name, input.description, ctx.user.id],
    );
    const spaceId = r.rows[0].id;
    await logActivity(db, ctx.org.id, spaceId, { userId: ctx.user.id }, "space.created", input.name);
    await audit(db, ctx.org.id, ctx.user.id, "space.created", input.name, { spaceId, matterId });
    return spaceId;
  });
  return json({ id });
});
