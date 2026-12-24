import { audit } from "@/lib/audit";
import { isUuid, withOrg } from "@/lib/db";
import { json, notFound, readJson, route } from "@/lib/http";
import { getSharedChat, renameChat } from "@/lib/chats";
import { isRunning } from "@/lib/chat-runs";

/** The thread's messages, for a page that waits on a plan to finish. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const data = await getSharedChat(ctx.org.id, ctx.user.id, id);
  if (!data) throw notFound("Chat");
  return json({ running: isRunning(id), messages: data.messages.map((m) => ({ id: m.id, role: m.role, content: m.content, edited: m.edited, sources: m.sources, steps: m.steps, notes: m.notes, mode: m.mode })) });
});

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Chat");
  const n = await withOrg(ctx.org.id, async (db) => {
    const r = await db.query<{ title: string }>("DELETE FROM chats WHERE id = $1 AND user_id = $2 RETURNING title", [id, ctx.user.id]);
    if (r.rows.length) await audit(db, ctx.org.id, ctx.user.id, "chat.deleted", r.rows[0].title, { chatId: id });
    return r.rows.length;
  });
  if (!n) throw notFound("Chat");
  return json({ ok: true });
});

/** Rename a thread, or share it with the firm. Only the thread's owner can do this. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Chat");
  const body = await readJson(req);
  if (typeof body.title === "string") return json({ title: await renameChat(ctx.org.id, ctx.user.id, id, body.title) });
  const shared = body.shared === true;
  const n = await withOrg(ctx.org.id, async (db) => {
    const r = await db.query<{ title: string }>("UPDATE chats SET shared = $3 WHERE id = $1 AND user_id = $2 RETURNING title", [id, ctx.user.id, shared]);
    if (r.rows.length) await audit(db, ctx.org.id, ctx.user.id, shared ? "chat.shared" : "chat.unshared", r.rows[0].title, { chatId: id });
    return r.rows.length;
  });
  if (!n) throw notFound("Chat");
  return json({ ok: true, shared });
});
