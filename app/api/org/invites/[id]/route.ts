import { isUuid } from "@/lib/db";
import { cancelInvite } from "@/lib/accounts";
import { json, notFound, route } from "@/lib/http";

export const DELETE = route<{ id: string }>(
  async (_req, ctx, { id }) => {
    if (!isUuid(id)) throw notFound("Invite");
    await cancelInvite(ctx.org.id, ctx.user.id, id);
    return json({ ok: true });
  },
  { admin: true, always: true },
);
