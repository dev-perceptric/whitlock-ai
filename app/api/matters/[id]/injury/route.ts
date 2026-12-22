import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { saveInjuryCase } from "@/lib/injury";

/** Save an injury case's details. On an open matter with no case yet, this adds one. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const injury = await withOrg(ctx.org.id, (db) => saveInjuryCase(db, ctx.org.id, ctx.user.id, id, body));
  return json({ injury });
});
