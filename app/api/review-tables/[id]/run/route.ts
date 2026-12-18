import { runReviewBatch } from "@/lib/review";
import { HttpError, json, route } from "@/lib/http";

export const maxDuration = 300;

export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  const result = await runReviewBatch(ctx.org.id, ctx.user.id, id);
  if (!result) throw new HttpError(404, "Table not found.");
  return json(result);
});
