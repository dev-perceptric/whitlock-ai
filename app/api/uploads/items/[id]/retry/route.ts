import { json, route } from "@/lib/http";
import { retryItem } from "@/lib/uploads";

/** Try a failed file again. If it never arrived, the answer says where to send it. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  return json({ target: await retryItem(ctx.org.id, ctx.user.id, id) });
});
