import { appUrl } from "@/lib/accounts";
import { json, route } from "@/lib/http";
import { checkWatches } from "@/lib/reg-watch";

export const maxDuration = 120;

/** Check the firm's watches now instead of waiting for the daily check. */
export const POST = route(async (req, ctx) => json({ added: await checkWatches(ctx.org.id, appUrl(req)) }));
