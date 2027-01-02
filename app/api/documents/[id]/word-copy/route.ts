import { requireDoc } from "@/lib/access";
import { withOrg } from "@/lib/db";
import { json, route } from "@/lib/http";
import { makeWordCopy } from "@/lib/reading";

/** Make an editable Word file from a PDF or text file, in the same folder. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, (db) => requireDoc(db, ctx.user.id, id, "edit"));
  return json(await makeWordCopy(ctx.org.id, ctx.user.id, id));
});
