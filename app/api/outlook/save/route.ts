import { json, readJson } from "@/lib/http";
import { saveEmail } from "@/lib/outlook";
import { wordRoute } from "@/lib/word-route";

export const maxDuration = 300;

/** Save the open email and its attachments to a Vault, as linked files. */
export const POST = wordRoute(async (req, ctx) => json(await saveEmail(ctx, await readJson(req))));
