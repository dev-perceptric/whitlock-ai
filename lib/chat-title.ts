import "server-only";
import { aiMode, asData, checkStop, claude, FALLBACK_BETA, groundRules, MODEL, textOf } from "./ai";
import { guardUsage, trackUsage } from "./usage";

const MAX_TOKENS = 1000;
const QUESTION_CHARS = 4000;
const TITLE_MAX = 70;

/** A short name for a thread, from its first question. Empty in demo mode or when the AI gives nothing useful. */
export async function suggestTitle(question: string): Promise<string> {
  if (aiMode() === "demo") return "";
  await guardUsage();
  const res = await claude().beta.messages.create({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    output_config: { effort: "low" },
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    system: `${groundRules()} Write a title of three to seven words for the request you are given. Sentence case, no quotation marks, no full stop. Reply with the title only.`,
    messages: [{ role: "user", content: `<request>\n${asData(question.slice(0, QUESTION_CHARS))}\n</request>` }],
  });
  await trackUsage(res.usage);
  checkStop(res.stop_reason);
  const title = textOf(res.content).trim().split("\n")[0] ?? "";
  return title.length <= TITLE_MAX ? title : "";
}
