import { requireMatter } from "@/lib/access";
import { withOrg } from "@/lib/db";
import { docketsFor, linkDocket } from "@/lib/dockets";
import { json, readJson, route } from "@/lib/http";

export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const dockets = await withOrg(ctx.org.id, async (db) => {
    await requireMatter(db, ctx.user.id, id);
    return docketsFor(db, id);
  });
  return json({ dockets });
});

/** Link the matter to a federal case on CourtListener. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const linkId = await withOrg(ctx.org.id, (db) => linkDocket(db, ctx.org.id, ctx.user.id, id, body));
  return json({ id: linkId });
});
