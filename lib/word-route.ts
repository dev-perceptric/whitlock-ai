import "server-only";
import { addinContext, type AddinContext } from "./addin";
import { errorResponse } from "./http";
import { inOrg } from "./usage";
import { assertWritable } from "./billing";
import { assertSwitchOn } from "./orgs";
import { assertCostlyLimit } from "./costly";

/**
 * Wrap an API route the Word add-in calls with its bearer token.
 * No cookies are used, so cross-site form posts cannot reach these.
 */
export function wordRoute(handler: (req: Request, ctx: AddinContext) => Promise<Response>) {
  return async (req: Request) => {
    try {
      const ctx = await addinContext(req);
      if (req.method !== "GET") await assertWritable(ctx.org.id);
      await assertSwitchOn(ctx.org.id, req);
      assertCostlyLimit(req, ctx.org.id, ctx.user.id);
      return await inOrg(ctx.org.id, () => handler(req, ctx), ctx.user.id);
    } catch (err) {
      return errorResponse(err, req);
    }
  };
}
