import { requireMatter } from "@/lib/access";
import { withOrg } from "@/lib/db";
import { dmsConnections, dmsLinksFor, linkWorkspace } from "@/lib/dms";
import { json, readJson, route } from "@/lib/http";

/** The matter's iManage and NetDocuments workspaces, and the person's own accounts there. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const data = await withOrg(ctx.org.id, async (db) => {
    await requireMatter(db, ctx.user.id, id);
    return { links: await dmsLinksFor(db, id), connections: await dmsConnections(db, ctx.user.id) };
  });
  return json(data);
});

/** Link the matter to a workspace. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const linkId = await withOrg(ctx.org.id, (db) => linkWorkspace(db, ctx.org.id, ctx.user.id, id, body));
  return json({ id: linkId });
});
