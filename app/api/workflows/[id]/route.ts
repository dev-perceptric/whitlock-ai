import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { parseInputs, parsePracticeArea, parseSteps, requireWorkflowEditor } from "@/lib/workflows";
import { HttpError, json, readJson, route, str } from "@/lib/http";

export const PUT = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Workflow not found.");
  const body = await readJson(req);
  const name = str(body.name, "Workflow name", 120);
  const description = str(body.description, "Description", 500, false);
  const steps = parseSteps(body.steps);
  const practiceArea = parsePracticeArea(body.practiceArea);
  const inputs = parseInputs(body.inputs);
  await withOrg(ctx.org.id, async (db) => {
    await requireWorkflowEditor(db, ctx.user.id, ctx.role, id);
    const r = await db.query(
      "UPDATE workflows SET name = $2, description = $3, steps = $4, practice_area = $5, inputs = $6, updated_at = now() WHERE id = $1",
      [id, name, description, JSON.stringify(steps), practiceArea, JSON.stringify(inputs)],
    );
    if (!r.rowCount) throw new HttpError(404, "Workflow not found.");
    // The draft copy the editor test-ran is no longer needed.
    if (isUuid(body.draftId)) await db.query("DELETE FROM workflows WHERE id = $1 AND created_by = $2 AND draft", [body.draftId, ctx.user.id]);
    await audit(db, ctx.org.id, ctx.user.id, "workflow.updated", name);
  });
  return json({ ok: true });
});

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Workflow not found.");
  await withOrg(ctx.org.id, async (db) => {
    await requireWorkflowEditor(db, ctx.user.id, ctx.role, id);
    const r = await db.query<{ name: string }>("DELETE FROM workflows WHERE id = $1 RETURNING name", [id]);
    if (!r.rows.length) throw new HttpError(404, "Workflow not found.");
    await audit(db, ctx.org.id, ctx.user.id, "workflow.deleted", r.rows[0].name);
  });
  return json({ ok: true });
});
