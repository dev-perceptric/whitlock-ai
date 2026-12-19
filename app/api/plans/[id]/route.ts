import { editPlan, parseSteps, planView } from "@/lib/task-plans";
import { json, readJson, route } from "@/lib/http";

/** A plan with its steps, notes and cost. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => json(await planView(ctx.org.id, ctx.user.id, id)));

/** Change the steps of a plan that has not been approved yet. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  return json({ plan: await editPlan(ctx.org.id, ctx.user.id, id, parseSteps(body.steps)) });
});
