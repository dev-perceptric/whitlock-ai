import { withOrg } from "@/lib/db";
import { enqueue } from "@/lib/jobs";
import { requireConnection } from "@/lib/connectors";
import { json, route } from "@/lib/http";

/** Check linked files for new versions now, in the background. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, (db) => requireConnection(db, ctx.user.id, id));
  await enqueue("connector-sync", ctx.org.id, { once: true }, { uniqueKey: `sync-now:${ctx.org.id}` });
  return json({ ok: true });
});
