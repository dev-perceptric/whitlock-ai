import "server-only";
import { addinContext, type AddinContext } from "./addin";
import { errorResponse } from "./http";
import { inOrg } from "./usage";

/**
 * Wrap an API route the Word add-in calls with its bearer token.
 * No cookies are used, so cross-site form posts cannot reach these.
 */
export function wordRoute(handler: (req: Request, ctx: AddinContext) => Promise<Response>) {
  return async (req: Request) => {
    try {
      const ctx = await addinContext(req);
      return await inOrg(ctx.org.id, () => handler(req, ctx));
    } catch (err) {
      return errorResponse(err);
    }
  };
}
