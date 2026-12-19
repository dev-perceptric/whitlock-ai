import "server-only";
import { scimErrorResponse, scimOrg } from "./scim";

// Strips one trailing slash from a URL. Matches the "/" in "https://x.com/"; leaves "https://x.com" alone.
// https://regex101.com/?regex=%5C%2F%24&testString=https%3A%2F%2Fx.com%2F
const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const scimBase = () => `${appUrl()}/api/scim/v2`;

type Handler<P> = (req: Request, orgId: string, params: P) => Promise<Response>;

/** SCIM routes: bearer token from the firm's Settings, SCIM-shaped errors. */
export function scimRoute<P = Record<string, string>>(handler: Handler<P>) {
  return async (req: Request, ctx: { params: Promise<P> }): Promise<Response> => {
    try {
      const orgId = await scimOrg(req);
      return await handler(req, orgId, await ctx.params);
    } catch (err) {
      return scimErrorResponse(err);
    }
  };
}
