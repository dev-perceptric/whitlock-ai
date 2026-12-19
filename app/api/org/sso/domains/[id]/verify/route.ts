import { verifyDomain } from "@/lib/sso";
import { isUuid } from "@/lib/db";
import { json, notFound, route } from "@/lib/http";

/** Look up the TXT record now. */
export const POST = route<{ id: string }>(
  async (_req, ctx, { id }) => {
    if (!isUuid(id)) throw notFound("Domain");
    return json(await verifyDomain(ctx.org.id, ctx.user.id, id));
  },
  { admin: true, always: true },
);
