import { json, readJson } from "@/lib/http";
import { askEmail } from "@/lib/outlook";
import { wordRoute } from "@/lib/word-route";

export const maxDuration = 300;

/** Ask about the open email, its attachments and the matter's Vault. */
export const POST = wordRoute(async (req, ctx) => json(await askEmail(ctx, await readJson(req))));
