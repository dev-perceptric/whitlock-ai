import { isUuid, withOrg } from "@/lib/db";
import { parseInputs, parsePracticeArea, parseSteps, readValues, startRun } from "@/lib/workflows";
import { checkNames } from "@/lib/templates";
import { BAD_REQUEST, HttpError, json, readJson, route, str } from "@/lib/http";

const NAME_MAX = 120;
const DESCRIPTION_MAX = 500;

/**
 * Test the editor's workflow before saving it. The workflow is kept as a
 * draft (out of the firm's lists) and run on the sample the user picked.
 */
export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const name = str(body.name, "Workflow name", NAME_MAX, false) || "Untitled workflow";
  const description = str(body.description, "Description", DESCRIPTION_MAX, false);
  const steps = parseSteps(body.steps);
  const inputs = parseInputs(body.inputs);
  const practiceArea = parsePracticeArea(body.practiceArea);
  const issues = checkNames(inputs.map((i) => i.key), steps);
  if (issues.length) throw new HttpError(BAD_REQUEST, issues[0].message);
  const draftId = await withOrg(ctx.org.id, async (db) => {
    const args = [name, description, JSON.stringify(steps), practiceArea, JSON.stringify(inputs)];
    const updated = isUuid(body.draftId)
      ? await db.query<{ id: string }>(
          `UPDATE workflows SET name = $3, description = $4, steps = $5, practice_area = $6, inputs = $7, updated_at = now()
            WHERE id = $1 AND created_by = $2 AND draft RETURNING id`,
          [body.draftId, ctx.user.id, ...args],
        )
      : null;
    if (updated?.rows.length) return updated.rows[0].id;
    const r = await db.query<{ id: string }>(
      "INSERT INTO workflows (org_id, created_by, draft, name, description, steps, practice_area, inputs) VALUES ($1, $2, true, $3, $4, $5, $6, $7) RETURNING id",
      [ctx.org.id, ctx.user.id, ...args],
    );
    return r.rows[0].id;
  });
  const values = body.values && typeof body.values === "object" ? readValues({ inputs: body.values }) : {};
  const runId = await startRun(ctx.org.id, ctx.user.id, draftId, values);
  return json({ draftId, runId });
});
