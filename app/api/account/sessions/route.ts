import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { endAllSessions, endSessionById, listSessions } from "@/lib/accounts";
import { json, route } from "@/lib/http";

/** Where you are signed in: browsers and Word. */
export const GET = route(async (_req, ctx) => json({ sessions: await listSessions(ctx.user.id, ctx.sessionHash) }), { allowMfaSetup: true, always: true });

/** ?id=... ends one sign-in; ?all=1 ends every one but this. */
export const DELETE = route(
  async (req, ctx) => {
    const url = new URL(req.url);
    if (url.searchParams.get("all") === "1") await endAllSessions(ctx.user.id, undefined, ctx.sessionHash);
    else await endSessionById(ctx.user.id, url.searchParams.get("id") ?? "");
    await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "user.signed_out_elsewhere", url.searchParams.get("all") === "1" ? "all other sign-ins" : "one sign-in"));
    return json({ ok: true });
  },
  { allowMfaSetup: true, always: true },
);
