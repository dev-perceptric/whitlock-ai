import { withOrg } from "@/lib/db";
import { unlinkDocket } from "@/lib/dockets";
import { json, route } from "@/lib/http";

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, (db) => unlinkDocket(db, ctx.org.id, ctx.user.id, ctx.role, id));
  return json({ ok: true });
});
