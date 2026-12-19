import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { parseSteps } from "@/lib/workflows";
import { json, readJson, route, str } from "@/lib/http";

export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const name = str(body.name, "Workflow name", 120);
  const description = str(body.description, "Description", 500, false);
  const steps = parseSteps(body.steps);
  const id = await withOrg(ctx.org.id, async (db) => {
    const r = await db.query<{ id: string }>(
      "INSERT INTO workflows (org_id, name, description, steps, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [ctx.org.id, name, description, JSON.stringify(steps), ctx.user.id],
    );
    await audit(db, ctx.org.id, ctx.user.id, "workflow.created", name);
    return r.rows[0].id;
  });
  return json({ id });
});
