import { json, route } from "@/lib/http";
import { removeNango } from "@/lib/nango";

/** Remove a connection here and at Nango. */
export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  await removeNango(ctx.org.id, ctx.user.id, id);
  return json({ ok: true });
});
