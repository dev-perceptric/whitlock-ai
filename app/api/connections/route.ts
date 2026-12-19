import { withOrg } from "@/lib/db";
import { isConfigured, listConnections, PROVIDERS } from "@/lib/connectors";
import { json, route } from "@/lib/http";

/** The user's own connections, and which providers the server can connect. */
export const GET = route(async (_req, ctx) => {
  const connections = await withOrg(ctx.org.id, (db) => listConnections(db, ctx.user.id));
  return json({ connections, available: PROVIDERS.filter(isConfigured) });
});
