import { readValues, startRun } from "@/lib/workflows";
import { json, readJson, route } from "@/lib/http";

/** Starts a run and answers at once. The steps keep running after the response is sent. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const runId = await startRun(ctx.org.id, ctx.user.id, id, readValues(body), typeof body.matterId === "string" && body.matterId ? body.matterId : null);
  return json({ runId });
});
