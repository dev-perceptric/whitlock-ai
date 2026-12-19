import { sendMessage } from "@/lib/chats";
import { AiError } from "@/lib/ai";
import { HttpError, json, readJson, route, str } from "@/lib/http";

export const maxDuration = 300;

export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const message = str(body.message, "Message", 20000);
  try {
    await sendMessage(ctx.org.id, ctx.user.id, id, message);
  } catch (err) {
    if (err instanceof AiError) throw new HttpError(502, err.message);
    throw err;
  }
  return json({ ok: true });
});
