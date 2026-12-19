import { createChat, parseSources } from "@/lib/chats";
import { json, readJson, route, str } from "@/lib/http";

/** Create an empty chat. The browser then streams the first message to /api/chats/[id]/stream. */
export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const message = str(body.message, "Message", 20000);
  const vaultId = typeof body.vaultId === "string" && body.vaultId ? body.vaultId : null;
  const id = await createChat(ctx.org.id, ctx.user.id, vaultId, message, parseSources(body.sources));
  return json({ id });
});
