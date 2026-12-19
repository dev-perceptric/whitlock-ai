import { runWorkflow } from "@/lib/workflows";
import { json, readJson, route } from "@/lib/http";

export const maxDuration = 800;

export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const runId = await runWorkflow(ctx.org.id, ctx.user.id, id, {
    text: typeof body.text === "string" ? body.text : undefined,
    documentId: typeof body.documentId === "string" && body.documentId ? body.documentId : undefined,
  });
  return json({ runId });
});
