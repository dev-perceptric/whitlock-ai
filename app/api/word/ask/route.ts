import { askInWord } from "@/lib/addin";
import { json, readJson } from "@/lib/http";
import { wordRoute } from "@/lib/word-route";

export const POST = wordRoute(async (req, ctx) => json(await askInWord(ctx, await readJson(req))));
