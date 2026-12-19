import { appUrl } from "@/lib/accounts";
import { audit } from "@/lib/audit";
import { hasCalendarLink, newCalendarLink, removeCalendarLink } from "@/lib/date-alerts";
import { withOrg } from "@/lib/db";
import { json, route } from "@/lib/http";

/** Whether the person has a calendar link. The link itself is shown only once, when made. */
export const GET = route(async (_req, ctx) => json({ on: await hasCalendarLink(ctx.org.id, ctx.user.id) }));

/** Make a new private calendar link. Any old link stops working. */
export const POST = route(async (req, ctx) => {
  const token = await newCalendarLink(ctx.org.id, ctx.user.id);
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "calendar.link_made", ctx.user.email, {}));
  return json({ url: `${appUrl(req)}/api/calendar/${token}` });
});

export const DELETE = route(async (_req, ctx) => {
  await removeCalendarLink(ctx.org.id, ctx.user.id);
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "calendar.link_removed", ctx.user.email, {}));
  return json({ ok: true });
});
