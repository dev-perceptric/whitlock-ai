import { withOrg } from "@/lib/db";
import { json, route } from "@/lib/http";
import { checkConnections, listNango } from "@/lib/nango";

/** After the pop-up: save what Nango has for this person in this firm, then list it. */
export const POST = route(async (_req, ctx) => {
  await checkConnections(ctx.org.id, ctx.user.id);
  return json({ connections: await withOrg(ctx.org.id, (db) => listNango(db, ctx.user.id)) });
});
