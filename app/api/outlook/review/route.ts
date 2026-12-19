import { appUrl } from "@/lib/accounts";
import { json, readJson } from "@/lib/http";
import { reviewAttachment } from "@/lib/outlook";
import { wordRoute } from "@/lib/word-route";

export const maxDuration = 300;

/** Full review of an attached contract, plus a link Outlook uses to attach the issues list to a reply. */
export const POST = wordRoute(async (req, ctx) => json(await reviewAttachment(ctx, await readJson(req), appUrl(req))));
