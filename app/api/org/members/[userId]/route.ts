import { isUuid, query, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { endAllSessions } from "@/lib/accounts";
import { queueSeatSync } from "@/lib/billing";
import { HttpError, json, route } from "@/lib/http";
import { forgetInbox } from "@/lib/inbox-triage";
import { forgetConnections } from "@/lib/connectors";
import { forgetNango } from "@/lib/nango";

export const DELETE = route<{ userId: string }>(
  async (_req, ctx, { userId }) => {
    if (!isUuid(userId)) throw new HttpError(404, "Member not found.");
    if (userId === ctx.user.id) throw new HttpError(400, "You cannot remove yourself.");
    const rows = await query<{ role: string; email: string }>(
      "SELECT m.role, u.email FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = $1 AND m.user_id = $2",
      [ctx.org.id, userId],
    );
    if (!rows.length) throw new HttpError(404, "Member not found.");
    if (rows[0].role === "owner") throw new HttpError(400, "The firm owner cannot be removed.");
    await query("DELETE FROM memberships WHERE org_id = $1 AND user_id = $2", [ctx.org.id, userId]);
    await endAllSessions(userId, ctx.org.id);
    await forgetNango(ctx.org.id, userId);
    await forgetConnections(ctx.org.id, userId);
    await forgetInbox(ctx.org.id, userId);
    await queueSeatSync(ctx.org.id);
    await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "member.removed", rows[0].email));
    return json({ ok: true });
  },
  { admin: true, always: true },
);
