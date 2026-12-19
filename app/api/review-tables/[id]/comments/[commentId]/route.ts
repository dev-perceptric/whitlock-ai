import { isUuid, withOrg } from "@/lib/db";
import { json, notFound, readJson, route } from "@/lib/http";
import { actorOf, resolveComment, tableFor } from "@/lib/review-team";

/** Resolve a comment, or open it again. */
export const PATCH = route<{ id: string; commentId: string }>(async (req, ctx, { id, commentId }) => {
  if (!isUuid(commentId)) throw notFound("Comment");
  const body = await readJson(req);
  await withOrg(ctx.org.id, async (db) => {
    const table = await tableFor(db, ctx.user.id, id, "see");
    await resolveComment(db, actorOf(ctx, req), table, commentId, body.resolved !== false);
  });
  return json({ ok: true });
});
