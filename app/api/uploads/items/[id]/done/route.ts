import { json, route } from "@/lib/http";
import { markSent } from "@/lib/uploads";

/** The browser finished sending the file. Queue it to be read. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  await markSent(ctx.org.id, ctx.user.id, id);
  return json({ ok: true });
});
