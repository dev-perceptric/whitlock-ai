import { after } from "next/server";
import { getRun, startRun } from "@/lib/workflows";
import { json, notFound, route } from "@/lib/http";

/** Starts a new run of the same workflow with the same inputs. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  const run = await getRun(ctx.org.id, ctx.user.id, id);
  if (!run) throw notFound("Run");
  const runId = await startRun(ctx.org.id, ctx.user.id, run.workflow_id, run.inputs, (task) => after(task));
  return json({ runId });
});
