import { disconnect } from "@/lib/connectors";
import { json, route } from "@/lib/http";

/** Disconnect. Tokens are deleted; imported files stay in their Vaults and stop syncing. */
export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  await disconnect(ctx.org.id, ctx.user.id, id);
  return json({ ok: true });
});
