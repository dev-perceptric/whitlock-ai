import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { aiMode, AiError, checkStop, claude, EFFORT, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { guardUsage, trackUsage } from "./usage";
import { MAX_INPUTS, MAX_STEPS, parseInputs, parsePracticeArea, parseSteps } from "./workflows";
import {
  inputKey,
  checkNames,
  INPUT_TYPES,
  PRACTICE_AREAS,
  TEMPLATES,
  type InputType,
  type NameIssue,
  type PracticeArea,
  type WorkflowInput,
  type WorkflowStep,
  type WorkflowTemplate,
} from "./templates";

const BUILD_MAX_TOKENS = 8000;
const IMPROVE_MAX_TOKENS = 4000;
const NAME_MAX = 120;
const DESCRIPTION_MAX = 500;
const TITLE_MAX = 120;
const PROMPT_MAX = 20000;
const NAME_WEIGHT = 3;
const MIN_WORD = 3;

export type BuiltWorkflow = {
  name: string;
  description: string;
  practiceArea: PracticeArea;
  inputs: WorkflowInput[];
  steps: WorkflowStep[];
};

export type BuildResult = { workflow: BuiltWorkflow; issues: NameIssue[]; source: "claude" | "starter"; starter?: string };

const BuildSchema = z.object({
  name: z.string().describe("Short workflow name, at most 6 words"),
  description: z.string().describe("One sentence on what the workflow does"),
  practice_area: z.enum(PRACTICE_AREAS),
  inputs: z
    .array(z.object({ label: z.string().describe("Short input name, e.g. Lease or Client name"), type: z.enum(INPUT_TYPES) }))
    .describe("What the person running the workflow provides. At most 5."),
  steps: z
    .array(z.object({ title: z.string().describe("Short step title"), prompt: z.string().describe("Full instructions for this step") }))
    .describe("Steps run in order. 2 to 5 steps is typical, at most 10."),
});

const ImproveSchema = z.object({ prompt: z.string().describe("The rewritten step prompt") });

const BUILD_SYSTEM = `You design workflows for Whitlock, an AI workspace for law firms. A workflow runs steps in order; each step sends one prompt to an AI model and saves its answer.

Inputs (what the person running it provides):
- file: one document, or pasted text
- files: 2 to 10 documents, joined together
- vault: every file in one Vault (a document collection)
- text: a short typed answer, such as a client name or a date

In a prompt, {{name}} inserts an input. The name is the input label in lowercase with underscores: "Client name" is {{client_name}}, "Lease" is {{lease}}. {{previous}} inserts the answer of the step before; never use it in the first step. Use no other {{names}}.

Write each prompt as complete instructions a careful lawyer would give: what to find, how to lay it out (tables and headings where they help), and to cite page numbers like [Page 3] and say plainly when something is not in the documents. Keep the number of steps small. Each step should do one clear job.`;

/** Turns the model's answer into a workflow the editor can load. Bad or duplicate parts are dropped. */
function normalize(raw: z.infer<typeof BuildSchema>): BuiltWorkflow {
  const seen = new Set<string>(["previous"]);
  const inputs = raw.inputs
    .map((x) => ({ label: x.label.trim().slice(0, TITLE_MAX), type: x.type as InputType }))
    .filter((x) => {
      const key = inputKey(x.label);
      if (!x.label || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_INPUTS);
  const steps = raw.steps
    .map((s) => ({ title: s.title.trim().slice(0, TITLE_MAX), prompt: s.prompt.trim().slice(0, PROMPT_MAX) }))
    .filter((s) => s.title && s.prompt)
    .slice(0, MAX_STEPS);
  if (!steps.length) throw new AiError("The AI did not return any steps. Try describing the task in more detail.");
  return {
    name: raw.name.trim().slice(0, NAME_MAX) || "New workflow",
    description: raw.description.trim().slice(0, DESCRIPTION_MAX),
    practiceArea: parsePracticeArea(raw.practice_area),
    inputs: parseInputs(inputs),
    steps: parseSteps(steps),
  };
}

const STOP_WORDS = new Set(["the", "and", "for", "every", "each", "with", "from", "that", "this", "into", "all", "our", "any", "are", "out", "check", "make", "find"]);

function words(text: string): string[] {
  // Words of 3+ letters. Matches "lease" in "every lease!"; rejects "of".
  // https://regex101.com/?regex=%5Ba-z%5D%7B3%2C%7D&flags=g&testString=every%20lease!
  return (text.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => w.length >= MIN_WORD && !STOP_WORDS.has(w));
}

/** How well a starter workflow matches the description. Words in its name count more. */
function score(t: WorkflowTemplate, want: string[]): number {
  const name = words(t.name);
  const body = words([t.description, ...t.steps.map((s) => s.title)].join(" "));
  const hit = (list: string[], w: string) => list.some((x) => x.startsWith(w.slice(0, MIN_WORD + 1)) || w.startsWith(x.slice(0, MIN_WORD + 1)));
  return want.reduce((n, w) => n + (hit(name, w) ? NAME_WEIGHT : 0) + (hit(body, w) ? 1 : 0), 0);
}

/** Without an API key: the starter workflow closest to the description, or a simple two-step workflow. */
export function demoBuild(description: string): BuildResult {
  const want = words(description);
  const best = TEMPLATES.map((t) => ({ t, n: score(t, want) })).reduce((a, b) => (b.n > a.n ? b : a), { t: TEMPLATES[0], n: 0 });
  if (best.n > 0) {
    const workflow: BuiltWorkflow = {
      name: best.t.name,
      description: best.t.description,
      practiceArea: best.t.practiceArea,
      inputs: best.t.inputs,
      steps: best.t.steps,
    };
    return { workflow, issues: checkNames(workflow.inputs.map((i) => i.key), workflow.steps), source: "starter", starter: best.t.name };
  }
  const workflow: BuiltWorkflow = {
    name: description.slice(0, NAME_MAX),
    description: description.slice(0, DESCRIPTION_MAX),
    practiceArea: "General",
    inputs: [],
    steps: [
      { title: "Review", prompt: `${description}\n\nWork from this document and cite page numbers:\n\n{{input}}` },
      { title: "Summary", prompt: "Write a short summary of the findings below for a busy lawyer, with the most important points first.\n\n{{previous}}" },
    ],
  };
  return { workflow, issues: [], source: "starter" };
}

/** Build a workflow from a plain description. Every {{name}} is checked before it is shown. */
export async function buildWorkflow(description: string): Promise<BuildResult> {
  if (aiMode() === "demo") return demoBuild(description);
  try {
    await guardUsage();
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: BUILD_MAX_TOKENS,
      system: BUILD_SYSTEM,
      output_config: { effort: EFFORT, format: betaZodOutputFormat(BuildSchema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      messages: [{ role: "user", content: `Build a workflow for this task:\n\n${description}` }],
    });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    if (!res.parsed_output) throw new AiError("The AI did not return a workflow. Try again.");
    const workflow = normalize(res.parsed_output);
    return { workflow, issues: checkNames(workflow.inputs.map((i) => i.key), workflow.steps), source: "claude" };
  } catch (err) {
    friendly(err);
  }
}

export type ImproveRequest = { title: string; prompt: string; note: string; names: string[]; first: boolean };

/** Rewrite one step's prompt from the user's note, keeping its {{names}} valid. */
export async function improveStep(req: ImproveRequest): Promise<string> {
  if (aiMode() === "demo") return `${req.prompt.trim()}\n\n${req.note.trim()}`;
  const allowed = [...req.names.map((n) => `{{${n}}}`), ...(req.first ? [] : ["{{previous}}"])].join(", ");
  try {
    await guardUsage();
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: IMPROVE_MAX_TOKENS,
      system: BUILD_SYSTEM,
      output_config: { effort: EFFORT, format: betaZodOutputFormat(ImproveSchema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      messages: [
        {
          role: "user",
          content: `Rewrite the prompt for the step "${req.title}" following the note. Keep what already works. You may use only these names: ${allowed}.\n\n<prompt>\n${req.prompt}\n</prompt>\n\n<note>\n${req.note}\n</note>`,
        },
      ],
    });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    const prompt = res.parsed_output?.prompt.trim();
    if (!prompt) throw new AiError("The AI did not return a new prompt. Try again.");
    return prompt.slice(0, PROMPT_MAX);
  } catch (err) {
    friendly(err);
  }
}
