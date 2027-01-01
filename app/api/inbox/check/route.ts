import { appUrl } from "@/lib/accounts";
import { withOrg } from "@/lib/db";
import { json, route } from "@/lib/http";
import { inboxProblem, listInbox, triageFirm } from "@/lib/inbox-triage";

export const maxDuration = 300;

/** Read the person's new email now instead of waiting for the daily run. */
export const POST = route(async (req, ctx) => {
  const added = await triageFirm(ctx.org.id, appUrl(req), ctx.user.id);
  const { items, problem } = await withOrg(ctx.org.id, async (db) => ({ items: await listInbox(db, ctx.user.id), problem: await inboxProblem(db, ctx.user.id) }));
  return json({ added, items, problem });
});
