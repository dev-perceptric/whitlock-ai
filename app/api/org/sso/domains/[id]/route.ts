import { removeDomain, setAutoJoin } from "@/lib/sso";
import { isUuid } from "@/lib/db";
import { json, notFound, readJson, route } from "@/lib/http";

/** Let new people from a verified domain join the firm on their first SSO sign-in. */
export const PATCH = route<{ id: string }>(
  async (req, ctx, { id }) => {
    if (!isUuid(id)) throw notFound("Domain");
    await setAutoJoin(ctx.org.id, ctx.user.id, id, (await readJson(req)).autoJoin === true);
    return json({ ok: true });
  },
  { admin: true, always: true },
);

export const DELETE = route<{ id: string }>(
  async (_req, ctx, { id }) => {
    if (!isUuid(id)) throw notFound("Domain");
    await removeDomain(ctx.org.id, ctx.user.id, id);
    return json({ ok: true });
  },
  { admin: true, always: true },
);
