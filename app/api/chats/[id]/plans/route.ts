import { parseSpeed } from "@/lib/ai";
import { outsideAllowed } from "@/lib/orgs";
import { createPlan } from "@/lib/task-plans";
import { pickSources } from "@/lib/sources";
import { fileIds } from "@/lib/chat-files";
import { json, readJson, route, str } from "@/lib/http";

export const maxDuration = 120;
const MAX_MESSAGE = 20000;

/** Plan mode: write a plan for this question. Nothing runs until it is approved. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const message = str(body.message, "Message", MAX_MESSAGE);
  const plan = await createPlan(ctx.org.id, ctx.user.id, id, message, {
    mode: body.mode === "draft" ? "draft" : "ask",
    outside: pickSources(body.sources),
    speed: parseSpeed(body.speed),
    allowed: await outsideAllowed(ctx.org.id),
    files: fileIds(body.files),
    quote: typeof body.quote === "string" ? body.quote : undefined,
  });
  return json({ plan });
});
