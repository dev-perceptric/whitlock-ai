import { isUuid, query, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { endAllSessions } from "@/lib/accounts";
import { json, notFound, route } from "@/lib/http";

/** An admin signs a member out of this firm everywhere: browsers and Word. */
export const DELETE = route<{ userId: string }>(
  async (_req, ctx, { userId }) => {
    const rows = isUuid(userId)
      ? await query<{ email: string }>("SELECT u.email FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = $1 AND m.user_id = $2", [ctx.org.id, userId])
      : [];
    if (!rows[0]) throw notFound("Member");
    await endAllSessions(userId, ctx.org.id, userId === ctx.user.id ? ctx.sessionHash : undefined);
    await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "member.signed_out", rows[0].email));
    return json({ ok: true });
  },
  { admin: true, always: true },
);
