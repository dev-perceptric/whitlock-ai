import { withOrg } from "@/lib/db";
import { saveSection } from "@/lib/demand";
import { json, readJson, route } from "@/lib/http";

/** Save an edit to a section, or approve it. "revision" is the one the person was looking at. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const input = {
    body: typeof body.body === "string" ? body.body : undefined,
    status: body.status === "approved" || body.status === "draft" ? body.status : undefined,
    revision: Number(body.revision),
  } as const;
  const section = await withOrg(ctx.org.id, (db) => saveSection(db, ctx.org.id, ctx.user.id, id, input));
  return json({ section });
});
