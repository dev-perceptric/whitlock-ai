import { withOrg } from "@/lib/db";
import { startFacts } from "@/lib/facts";
import { json, route } from "@/lib/http";

/** Read the Vault's new and changed files for facts, in the background. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  const runId = await withOrg(ctx.org.id, (db) => startFacts(db, ctx.org.id, ctx.user.id, id));
  return json({ runId });
});
