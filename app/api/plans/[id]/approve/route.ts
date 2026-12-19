import { approvePlan, parseSteps } from "@/lib/task-plans";
import { json, readJson, route } from "@/lib/http";

/** Approve the plan (with any last edits) and start it in the background. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const steps = body.steps === undefined ? null : parseSteps(body.steps);
  return json({ plan: await approvePlan(ctx.org.id, ctx.user.id, id, steps) });
});
