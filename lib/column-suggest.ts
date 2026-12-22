import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AiError, aiMode, checkStop, claude, EFFORT, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { guardUsage, trackUsage } from "./usage";
import type { PresetColumn } from "./presets";

// From a column's name ("Change of control") to a clear question, an answer format and choices.
// Common names have a ready answer. Any other name goes to the AI.

export type Suggestion = Omit<PresetColumn, "label"> & { options: string[] };
type Preset = Suggestion & { names: string[] };

const MAX_TOKENS = 2000;
const QUESTION_MAX = 1000;
const MAX_OPTIONS = 20;
const OPTION_MAX = 40;
/** Formats a suggestion may use. A playbook rule column is made from a playbook instead. */
const KINDS = ["text", "verbatim", "date", "money", "yes_no", "number", "list", "tag"] as const;

const PRESETS: Preset[] = [
  { names: ["parties", "party names"], kind: "list", options: [], question: "Who are the parties to this agreement? Give each party's full legal name and its role, such as landlord or tenant." },
  { names: ["governing law", "applicable law", "choice of law"], kind: "text", options: [], question: "Which law governs this agreement? Give only the name of the law, such as New York law." },
  { names: ["jurisdiction", "disputes", "dispute resolution", "arbitration"], kind: "text", options: [], question: "How are disputes resolved? Name the court or arbitration body, the place, and any steps that must come first." },
  { names: ["effective date", "start date", "commencement date"], kind: "date", options: [], question: "On what date does this agreement take effect?" },
  { names: ["expiry date", "expiration date", "end date"], kind: "date", options: [], question: "On what date does this agreement end, before any renewal?" },
  { names: ["term", "term and renewal", "renewal", "auto renewal"], kind: "text", options: [], question: "How long does this agreement last? Say whether it renews by itself, for how long, and how a party stops the renewal." },
  { names: ["termination", "termination rights"], kind: "text", options: [], question: "Who can end this agreement early, and for what reasons? Include the notice required and any time allowed to fix a breach." },
  { names: ["change of control"], kind: "text", options: [], question: "What happens on a change of control? Say what counts as one, whether consent is needed, and any right to terminate or be paid early." },
  { names: ["assignment", "assignability"], kind: "text", options: [], question: "Can a party assign this agreement? Say whether consent is needed and any exceptions, such as transfers to an affiliate." },
  { names: ["liability cap", "limitation of liability", "cap on liability"], kind: "text", options: [], question: "Is liability capped? Give the cap, how it is worked out, and anything carved out of it." },
  { names: ["indemnity", "indemnification", "indemnities"], kind: "text", options: [], question: "Who indemnifies whom, and for which losses? Include any limits on the indemnity." },
  { names: ["payment terms", "fees", "payment"], kind: "text", options: [], question: "What must be paid, by whom and when? Include the currency and what happens if a payment is late." },
  { names: ["confidentiality", "confidentiality term"], kind: "text", options: [], question: "What must be kept confidential, for how long, and what are the exceptions?" },
  { names: ["non compete", "noncompete", "restrictive covenants"], kind: "text", options: [], question: "Is any party stopped from competing or soliciting? Give the activity, the area and how long it lasts." },
  { names: ["mutual or one way", "nda type", "direction"], kind: "tag", options: ["Mutual", "One-way"], question: "Do both parties owe confidentiality duties to each other, or only one of them?" },
];

/** "Mutual or one-way?" becomes "mutual or one way", so small differences in typing still match. */
const plain = (s: string) =>
  Array.from(s.toLowerCase())
    .map((c) => ((c >= "a" && c <= "z") || (c >= "0" && c <= "9") ? c : " "))
    .join("")
    .split(" ")
    .filter(Boolean)
    .join(" ");

const Schema = z.object({
  question: z.string().describe("The question to ask each file, in one to three plain sentences. Say what to find, never how to format the answer."),
  kind: z.enum(KINDS).describe("text: a short answer. verbatim: the clause word for word. date, money, number: one value. yes_no: yes or no with a reason. list: several items. tag: one of a few fixed choices."),
  options: z.array(z.string()).describe("For tag only: two to eight short choices that do not overlap. Otherwise empty."),
});

export async function suggestColumn(label: string): Promise<Suggestion> {
  const preset = PRESETS.find((p) => p.names.includes(plain(label)));
  if (preset) return { question: preset.question, kind: preset.kind, options: preset.options };
  if (aiMode() === "demo") return { question: `What does this document say about ${label.trim().toLowerCase()}?`, kind: "text", options: [] };
  try {
    await guardUsage();
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: EFFORT, format: betaZodOutputFormat(Schema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system:
        "You write the question behind one column of a legal review table. The question is asked of every file on its own. " +
        "Name the details a lawyer would want, such as who, how much, how long, notice, consent and exceptions, when they fit the topic. Do not assume the clause exists.",
      messages: [{ role: "user", content: `Column name: ${label.trim()}` }],
    });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    const out = res.parsed_output;
    if (!out?.question.trim()) throw new AiError("The AI did not return a question. Try again.");
    const options = out.options.map((o) => o.trim().slice(0, OPTION_MAX)).filter(Boolean).slice(0, MAX_OPTIONS);
    const tag = out.kind === "tag" && options.length > 1;
    return { question: out.question.trim().slice(0, QUESTION_MAX), kind: out.kind === "tag" && !tag ? "text" : out.kind, options: tag ? options : [] };
  } catch (err) {
    friendly(err);
  }
}
