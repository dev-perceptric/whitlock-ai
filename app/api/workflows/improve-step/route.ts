import { improveStep } from "@/lib/builder";
import { inputKey } from "@/lib/templates";
import { MAX_INPUTS } from "@/lib/workflows";
import { json, readJson, route, str } from "@/lib/http";

const TITLE_MAX = 120;
const PROMPT_MAX = 20000;
const NOTE_MAX = 2000;

/** Rewrite one step's prompt from the user's note: { title, prompt, note, names, first }. */
export const POST = route(async (req) => {
  const body = await readJson(req);
  const names = (Array.isArray(body.names) ? body.names : []).slice(0, MAX_INPUTS).map((n) => inputKey(String(n)));
  const prompt = await improveStep({
    title: str(body.title, "Step title", TITLE_MAX, false) || "Step",
    prompt: str(body.prompt, "Prompt", PROMPT_MAX),
    note: str(body.note, "What to change", NOTE_MAX),
    names: names.length ? names : ["input"],
    first: body.first === true,
  });
  return json({ prompt });
});
