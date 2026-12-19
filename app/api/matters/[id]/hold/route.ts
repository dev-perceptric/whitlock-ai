import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { setHold } from "@/lib/matters";

/** Put a matter on legal hold ({on: true, reason}) or lift it ({on: false}). Admins only. */
export const PUT = route<{ id: string }>(
  async (req, ctx, { id }) => {
    const body = await readJson(req);
    const on = body.on === true;
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    const matter = await withOrg(ctx.org.id, (db) => setHold(db, ctx.org.id, ctx.user.id, id, on, reason));
    return json({ hold: matter.hold, reason: matter.hold_reason });
  },
  { admin: true, always: true },
);
