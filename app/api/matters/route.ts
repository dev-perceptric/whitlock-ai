import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { json, readJson, route } from "@/lib/http";
import { startInjuryCase } from "@/lib/injury";
import { listMatters, matterInput } from "@/lib/matters";

/** Matters the user can see. ?open=1 lists open matters only (for pickers). */
export const GET = route(async (req, ctx) => {
  const url = new URL(req.url);
  const status = url.searchParams.get("open") ? "open" : "";
  const matters = await withOrg(ctx.org.id, (db) => listMatters(db, ctx.user.id, url.searchParams.get("q") ?? "", status));
  return json({ matters: matters.map((m) => ({ id: m.id, number: m.number, name: m.name, client: m.client, status: m.status })) });
});

/** Open a new matter. The person who opens it leads its team. kind "injury" also sets up the injury case. */
export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const input = matterInput(body);
  const id = await withOrg(ctx.org.id, async (db) => {
    const r = await db.query<{ id: string }>(
      "INSERT INTO matters (org_id, number, name, client, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [ctx.org.id, input.number, input.name, input.client, ctx.user.id],
    );
    const matterId = r.rows[0].id;
    await db.query("INSERT INTO matter_members (org_id, matter_id, user_id, role, added_by) VALUES ($1, $2, $3, 'lead', $3)", [ctx.org.id, matterId, ctx.user.id]);
    await audit(db, ctx.org.id, ctx.user.id, "matter.created", input.name, { matterId, number: input.number });
    if (body.kind === "injury") await startInjuryCase(db, ctx.org.id, ctx.user.id, matterId);
    return matterId;
  });
  return json({ id });
});
