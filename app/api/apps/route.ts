import { withOrg } from "@/lib/db";
import { json, route } from "@/lib/http";
import { listNango } from "@/lib/nango";

/** The person's own connected apps. */
export const GET = route(async (_req, ctx) => json({ connections: await withOrg(ctx.org.id, (db) => listNango(db, ctx.user.id)) }));
