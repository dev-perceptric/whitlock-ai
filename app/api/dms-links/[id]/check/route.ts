import { requireMatter } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { syncLink } from "@/lib/dms";
import { notFound } from "@/lib/errors";
import { json, route } from "@/lib/http";

export const maxDuration = 300;

/** Check the workspace for new files now. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, async (db) => {
    const r = isUuid(id) ? await db.query<{ matter_id: string }>("SELECT matter_id FROM dms_links WHERE id = $1", [id]) : null;
    if (!r?.rows[0]) throw notFound("Workspace link");
    await requireMatter(db, ctx.user.id, r.rows[0].matter_id);
  });
  return json({ imported: await syncLink(ctx.org.id, id) });
});
