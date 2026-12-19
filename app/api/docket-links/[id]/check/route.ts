import { withOrg } from "@/lib/db";
import { checkNow } from "@/lib/dockets";
import { json, route } from "@/lib/http";

/** Check the docket for new filings now. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, (db) => checkNow(db, ctx.org.id, ctx.user.id, id));
  return json({ ok: true });
});
