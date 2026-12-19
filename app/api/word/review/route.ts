import { reviewInWord } from "@/lib/addin";
import { json, readJson } from "@/lib/http";
import { wordRoute } from "@/lib/word-route";

export const maxDuration = 300;

/** Full review of the open Word document: playbook, risks and proofread. */
export const POST = wordRoute(async (req, ctx) => json(await reviewInWord(ctx, await readJson(req))));
