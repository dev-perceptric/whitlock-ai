import { isAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { withOrg } from "@/lib/db";
import { FORBIDDEN, HttpError, json, notFound, route } from "@/lib/http";
import { removeWatch } from "@/lib/reg-watch";

/** The person who set a watch, or a firm admin, can remove it. */
export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) =>
  withOrg(ctx.org.id, async (db) => {
    const w = await db.query<{ topic: string; created_by: string | null }>("SELECT topic, created_by FROM reg_watches WHERE id = $1", [id]);
    if (!w.rows[0]) throw notFound("Watch");
    if (w.rows[0].created_by !== ctx.user.id && !isAdmin(ctx.role)) throw new HttpError(FORBIDDEN, "Only the person who set this watch or an admin can remove it.");
    await removeWatch(db, id);
    await audit(db, ctx.org.id, ctx.user.id, "watch.removed", w.rows[0].topic, { watchId: id });
    return json({ ok: true });
  }),
);
