import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { actorOf, addComment, tableFor, teamState } from "@/lib/review-team";

export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const comments = await withOrg(ctx.org.id, async (db) => {
    await tableFor(db, ctx.user.id, id, "see");
    return (await teamState(db, id)).comments;
  });
  return json({ comments });
});

/** Comment on a cell or a row. Anyone who can see the Vault can comment. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const commentId = await withOrg(ctx.org.id, async (db) => {
    const table = await tableFor(db, ctx.user.id, id, "see");
    return addComment(db, actorOf(ctx, req), table, { columnId: body.columnId, documentId: body.documentId, body: body.body, mentions: body.mentions });
  });
  return json({ id: commentId });
});
