import { withOrg } from "@/lib/db";
import { undoSection } from "@/lib/demand";
import { json, readJson, route } from "@/lib/http";

/** Bring back a section's text from before the last change. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const section = await withOrg(ctx.org.id, (db) => undoSection(db, ctx.org.id, ctx.user.id, id, Number(body.revision)));
  return json({ section });
});
