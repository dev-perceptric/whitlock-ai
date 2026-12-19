import { reviewProgress, startReview } from "@/lib/review";
import { json, notFound, route } from "@/lib/http";

/** Start filling the table's empty cells in the background. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!(await startReview(ctx.org.id, ctx.user.id, id))) throw notFound("Table");
  return json({ queued: true });
});

/** Whether the fill is still running, and how many cells are left. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const progress = await reviewProgress(ctx.org.id, ctx.user.id, id);
  if (!progress) throw notFound("Table");
  return json(progress);
});
