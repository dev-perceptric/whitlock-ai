import { json, readJson, route } from "@/lib/http";
import { allowedApps, NANGO_APPS, nangoOn, setAllowedApps, webhooksOn } from "@/lib/nango";

/** The apps people may connect, and whether Nango is set up on this server. */
export const GET = route(async (_req, ctx) => json({ on: nangoOn(), webhooks: webhooksOn(), apps: NANGO_APPS, allowed: await allowedApps(ctx.org.id) }));

/** The firm owner picks which apps are allowed. */
export const PUT = route(
  async (req, ctx) => {
    const body = await readJson(req);
    return json({ allowed: await setAllowedApps(ctx.org.id, ctx.user.id, body.apps) });
  },
  { owner: true },
);
