import { json, readJson } from "@/lib/http";
import { draftReply } from "@/lib/outlook";
import { wordRoute } from "@/lib/word-route";

export const maxDuration = 300;

/** Draft a reply to the open email. Outlook opens it in a reply window. */
export const POST = wordRoute(async (req, ctx) => json({ draft: await draftReply(ctx, await readJson(req)) }));
