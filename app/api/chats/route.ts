import { createChat, sendMessage } from "@/lib/chats";
import { AiError } from "@/lib/ai";
import { json, readJson, route, str } from "@/lib/http";

export const maxDuration = 300;

export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const message = str(body.message, "Message", 20000);
  const vaultId = typeof body.vaultId === "string" && body.vaultId ? body.vaultId : null;
  const id = await createChat(ctx.org.id, ctx.user.id, vaultId, message);
  try {
    await sendMessage(ctx.org.id, ctx.user.id, id, message);
  } catch (err) {
    if (err instanceof AiError) return json({ id, error: err.message });
    throw err;
  }
  return json({ id });
});

