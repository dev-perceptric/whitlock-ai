import { playbookInWord } from "@/lib/addin";
import { json, readJson } from "@/lib/http";
import { wordRoute } from "@/lib/word-route";

export const maxDuration = 300;

/** Check the open document against a playbook. */
export const POST = wordRoute(async (req, ctx) => json({ results: await playbookInWord(ctx, await readJson(req)) }));
