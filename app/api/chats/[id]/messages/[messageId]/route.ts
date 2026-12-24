import { saveDraft } from "@/lib/chats";
import { json, readJson, route, str } from "@/lib/http";

const MAX_MARKDOWN = 400_000;

/** Save the person's own version of an answer: { edited: Markdown }, or { edited: null } to go back to the answer. */
export const PATCH = route<{ id: string; messageId: string }>(async (req, ctx, { id, messageId }) => {
  const body = await readJson(req);
  await saveDraft(ctx.org.id, ctx.user.id, id, messageId, body.edited === null ? null : str(body.edited, "Draft", MAX_MARKDOWN, false));
  return json({ ok: true });
});
