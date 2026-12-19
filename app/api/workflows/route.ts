import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { parseInputs, parsePracticeArea, parseSteps } from "@/lib/workflows";
import { json, readJson, route, str } from "@/lib/http";

export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const name = str(body.name, "Workflow name", 120);
  const description = str(body.description, "Description", 500, false);
  const steps = parseSteps(body.steps);
  const practiceArea = parsePracticeArea(body.practiceArea);
  const inputs = parseInputs(body.inputs);
  const id = await withOrg(ctx.org.id, async (db) => {
    // A workflow the editor test-ran is kept as a draft; saving turns it into a real one, test run included.
    const promoted = isUuid(body.draftId)
      ? await db.query<{ id: string }>(
          `UPDATE workflows SET draft = false, name = $3, description = $4, steps = $5, practice_area = $6, inputs = $7, updated_at = now()
            WHERE id = $1 AND created_by = $2 AND draft RETURNING id`,
          [body.draftId, ctx.user.id, name, description, JSON.stringify(steps), practiceArea, JSON.stringify(inputs)],
        )
      : null;
    if (promoted?.rows.length) {
      await audit(db, ctx.org.id, ctx.user.id, "workflow.created", name);
      return promoted.rows[0].id;
    }
    const r = await db.query<{ id: string }>(
      "INSERT INTO workflows (org_id, name, description, steps, practice_area, inputs, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id",
      [ctx.org.id, name, description, JSON.stringify(steps), practiceArea, JSON.stringify(inputs), ctx.user.id],
    );
    await audit(db, ctx.org.id, ctx.user.id, "workflow.created", name);
    return r.rows[0].id;
  });
  return json({ id });
});
