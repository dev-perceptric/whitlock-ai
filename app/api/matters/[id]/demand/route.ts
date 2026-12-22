import { withOrg } from "@/lib/db";
import { setDemandAmount } from "@/lib/demand";
import { json, readJson, route } from "@/lib/http";

/** Set the amount the demand letter asks for. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const amount = await withOrg(ctx.org.id, (db) => setDemandAmount(db, ctx.org.id, ctx.user.id, id, body.amount));
  return json({ amount });
});
