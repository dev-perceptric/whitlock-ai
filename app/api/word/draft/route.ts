import { draftInWord } from "@/lib/addin";
import { json, readJson } from "@/lib/http";
import { wordRoute } from "@/lib/word-route";

export const POST = wordRoute(async (req, ctx) => json({ draft: await draftInWord(ctx, await readJson(req)) }));
