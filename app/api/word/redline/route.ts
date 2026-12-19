import { redlineInWord } from "@/lib/addin";
import { json, readJson } from "@/lib/http";
import { wordRoute } from "@/lib/word-route";

/** Plan edits. The task pane applies them in Word as tracked changes with comments. */
export const POST = wordRoute(async (req, ctx) => json({ edits: await redlineInWord(ctx, await readJson(req)) }));
