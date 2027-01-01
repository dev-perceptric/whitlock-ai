import { getRun, startRun } from "@/lib/workflows";
import { BAD_REQUEST, HttpError, json, notFound, route } from "@/lib/http";

/** Starts a new run of the same workflow with the same inputs. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  const run = await getRun(ctx.org.id, ctx.user.id, id);
  if (!run) throw notFound("Run");
  if (run.deleted) throw new HttpError(BAD_REQUEST, "This workflow was deleted, so it can't run again.");
  const runId = await startRun(ctx.org.id, ctx.user.id, run.workflow_id, run.inputs, run.matter_id);
  return json({ runId });
});
