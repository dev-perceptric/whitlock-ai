import { withOrg } from "@/lib/db";
import { json, route } from "@/lib/http";
import { listInbox } from "@/lib/inbox-triage";

/** The person's emails that need action, from inbox triage. */
export const GET = route(async (_req, ctx) => json({ items: await withOrg(ctx.org.id, (db) => listInbox(db, ctx.user.id)) }));
