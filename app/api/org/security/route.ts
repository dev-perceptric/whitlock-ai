import { query, withOrg } from "@/lib/db";
import { securitySettings } from "@/lib/orgs";
import { audit } from "@/lib/audit";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";

const MIN_HOURS = 8;
const MAX_HOURS = 720;
const MIN_IDLE = 15;
const MAX_IDLE = 10_080;

/** Firm sign-in rules: require two-step, session length, idle timeout. Admins only. */
export const PATCH = route(
  async (req, ctx) => {
    const body = await readJson(req);
    const now = await securitySettings(ctx.org.id);
    const hours = body.sessionHours === undefined ? now.session_hours : Number(body.sessionHours);
    const idleIn = body.idleMinutes === null ? null : Number(body.idleMinutes);
    const idle = body.idleMinutes === undefined ? now.idle_minutes : idleIn;
    if (!Number.isInteger(hours) || hours < MIN_HOURS || hours > MAX_HOURS) throw new HttpError(BAD_REQUEST, "Session length must be 8 to 720 hours.");
    if (idle !== null && (!Number.isInteger(idle) || idle < MIN_IDLE || idle > MAX_IDLE)) throw new HttpError(BAD_REQUEST, "Idle timeout must be 15 minutes to 7 days.");
    const requireMfa = typeof body.requireMfa === "boolean" ? body.requireMfa : now.require_mfa;
    if (requireMfa && !ctx.mfaOk) throw new HttpError(BAD_REQUEST, "Turn on two-step sign-in for yourself first, then sign in with it.");
    await query("UPDATE organizations SET require_mfa = $2, session_hours = $3, idle_minutes = $4 WHERE id = $1", [ctx.org.id, requireMfa, hours, idle]);
    await withOrg(ctx.org.id, (db) =>
      audit(db, ctx.org.id, ctx.user.id, "firm.security_changed", `Two-step ${requireMfa ? "required" : "optional"}, sessions ${hours}h, idle ${idle ?? "off"}`, { requireMfa, hours, idle }),
    );
    return json({ requireMfa, sessionHours: hours, idleMinutes: idle });
  },
  { admin: true, always: true },
);
