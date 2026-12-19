import { newScimToken, revokeScimToken } from "@/lib/sso";
import { json, route } from "@/lib/http";

/** A new SCIM token, shown once. The old one stops working. */
export const POST = route(async (_req, ctx) => json({ token: await newScimToken(ctx.org.id, ctx.user.id) }), { owner: true, always: true });

export const DELETE = route(
  async (_req, ctx) => {
    await revokeScimToken(ctx.org.id, ctx.user.id);
    return json({ ok: true });
  },
  { owner: true, always: true },
);
