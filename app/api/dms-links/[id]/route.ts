import { withOrg } from "@/lib/db";
import { unlinkWorkspace } from "@/lib/dms";
import { json, route } from "@/lib/http";

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, (db) => unlinkWorkspace(db, ctx.org.id, ctx.user.id, ctx.role, id));
  return json({ ok: true });
});
