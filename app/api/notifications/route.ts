import { isUuid, withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { listNotifications, markOneRead, markRead, unreadCount } from "@/lib/notifications";

export const GET = route(async (_req, ctx) => {
  const data = await withOrg(ctx.org.id, async (db) => ({
    notifications: await listNotifications(db, ctx.user.id),
    unread: await unreadCount(db, ctx.user.id),
  }));
  return json(data);
});

/** Mark notifications read: one ({ id }), those for one page ({ link }), or all. Works in a read-only firm too. */
export const POST = route(
  async (req, ctx) => {
    const body = await readJson(req);
    const link = typeof body.link === "string" && body.link.startsWith("/") ? body.link : null;
    await withOrg(ctx.org.id, (db) => (isUuid(body.id) ? markOneRead(db, ctx.user.id, body.id) : markRead(db, ctx.user.id, link)));
    return json({ ok: true });
  },
  { always: true },
);
