import { audit } from "@/lib/audit";
import { isUuid, withOrg } from "@/lib/db";
import { json, notFound, readJson, route } from "@/lib/http";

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

/** Share or unshare a thread with the firm. Only the thread's owner can do this. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Chat");
  const body = await readJson(req);
  const shared = body.shared === true;
  const n = await withOrg(ctx.org.id, async (db) => {
    const r = await db.query<{ title: string }>("UPDATE chats SET shared = $3 WHERE id = $1 AND user_id = $2 RETURNING title", [id, ctx.user.id, shared]);
    if (r.rows.length) await audit(db, ctx.org.id, ctx.user.id, shared ? "chat.shared" : "chat.unshared", r.rows[0].title, { chatId: id });
    return r.rows.length;
  });
  if (!n) throw notFound("Chat");
  return json({ ok: true, shared });
});
