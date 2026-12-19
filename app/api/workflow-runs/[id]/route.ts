import { getRun } from "@/lib/workflows";
import { json, notFound, route } from "@/lib/http";

/** A run's status and outputs, for pages that watch a run. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const run = await getRun(ctx.org.id, ctx.user.id, id);
  if (!run) throw notFound("Run");
  return json({ status: run.status, outputs: run.outputs, error: run.error, input: run.input_label });
});
