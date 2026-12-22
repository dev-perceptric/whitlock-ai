import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { createRequests } from "@/lib/record-requests";

/** Write one draft letter per provider for records that look missing. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  return json({ ids: await withOrg(ctx.org.id, (db) => createRequests(db, ctx.org.id, ctx.user.id, id, body)) });
});
