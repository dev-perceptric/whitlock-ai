import { appUrl } from "@/lib/accounts";
import { withOrg } from "@/lib/db";
import { json, route } from "@/lib/http";
import { checkWatches, watchProblems } from "@/lib/reg-watch";

export const maxDuration = 120;

/** Check the firm's watches now instead of waiting for the daily check. Says which sources could not be read. */
export const POST = route(async (req, ctx) => {
  const added = await checkWatches(ctx.org.id, appUrl(req));
  return json({ added, problems: await withOrg(ctx.org.id, watchProblems) });
});
