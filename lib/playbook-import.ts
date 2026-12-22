import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AiError, aiMode, checkStop, claude, escapeAttr, asData, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { BAD_REQUEST, HttpError } from "./errors";
import { withFirm } from "./firm-profile";
import { MAX_RULES, type Rule } from "./playbooks";
import { snapFind } from "./textmatch";
import { guardUsage, trackUsage } from "./usage";

// Turns a firm's own negotiation guide (Word, PDF or text) into playbook rules.
// Each rule keeps the wording it came from, so a lawyer can check it before saving.

const MAX_TOKENS = 32000;
const MAX_CHARS = 400_000;
const HEADING_MAX = 80;

export type ImportedRule = Rule & { source: string };
export type ImportResult = {
  rules: ImportedRule[];
  /** Plain notes for the person: what was left out, and why. */
  notes: string[];
};

const Schema = z.object({
  rules: z.array(
    z.object({
      clause: z.string().describe("Short clause name."),
      preferred: z.string().describe("The position the guide asks for. Empty if it gives none."),
      fallback: z.string().describe("Positions the guide accepts when the preferred one is refused, best first. Empty if none."),
      never: z.string().describe("What the guide says never to accept, plus when to ask a partner. Empty if none."),
      sample: z.string().describe("Sample wording copied exactly from the guide. Empty if none."),
      source: z.string().describe("One passage copied exactly from the guide that this rule comes from."),
    }),
  ),
  left_out: z.array(z.string()).describe("Parts of the guide that are not in any rule, each in a few words. Empty if none."),
});

export async function importRules(filename: string, pages: string[]): Promise<ImportResult> {
  const text = pages.join("\n\n").trim();
  if (!text) throw new HttpError(BAD_REQUEST, "There is no text in this file. If it is a scan, please use the Word version.");
  const found = aiMode() === "demo" ? demoImport(text) : await claudeImport(filename, text);
  const lines = text.split("\n");
  const kept = found.rules.filter((r) => r.clause.trim() && (r.preferred || r.fallback || r.never)).filter((r) => r.source.trim() && (!!snapFind(lines, r.source) || !!snapFind([text], r.source)));
  const unproven = found.rules.length - kept.length;
  const over = Math.max(0, kept.length - MAX_RULES);
  return {
    rules: kept.slice(0, MAX_RULES),
    notes: [
      text.length > MAX_CHARS ? "This guide is very long, so its last part was not read." : "",
      unproven ? `${unproven} ${unproven === 1 ? "rule was" : "rules were"} dropped because the wording behind ${unproven === 1 ? "it" : "them"} could not be found in your file.` : "",
      over ? `A playbook holds ${MAX_RULES} rules, so the last ${over} were left out. You can put them in a second playbook.` : "",
      found.leftOut.length ? `Not turned into rules: ${found.leftOut.join("; ")}.` : "",
    ].filter(Boolean),
  };
}

type Found = { rules: ImportedRule[]; leftOut: string[] };

async function claudeImport(filename: string, text: string): Promise<Found> {
  try {
    await guardUsage();
    const stream = claude().beta.messages.stream({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: "high", format: betaZodOutputFormat(Schema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: await withFirm(
        "You turn a law firm's own negotiation guide into playbook rules, one rule per clause. Keep the firm's positions exactly as the guide states them. " +
          "Never add a position the guide does not give; leave that field empty. When the guide is unclear, keep its own words. Copy sample wording and sources exactly.",
      ),
      messages: [{ role: "user", content: `<guide name="${escapeAttr(filename)}">\n${asData(text.slice(0, MAX_CHARS))}\n</guide>\n\nWrite the rules.` }],
    });
    const res = await stream.finalMessage();
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    if (!res.parsed_output) throw new AiError("The AI could not turn this file into rules. Please try again.");
    return { rules: res.parsed_output.rules, leftOut: res.parsed_output.left_out };
  } catch (err) {
    friendly(err);
  }
}

const LABELS: Record<string, "preferred" | "fallback" | "never" | "sample"> = {
  preferred: "preferred",
  standard: "preferred",
  position: "preferred",
  fallback: "fallback",
  acceptable: "fallback",
  never: "never",
  "never ok": "never",
  unacceptable: "never",
  sample: "sample",
};

/** Demo mode: a short line starts a rule, and lines such as "Fallback: up to three years" fill it in. */
function demoImport(text: string): Found {
  const rules = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .reduce<ImportedRule[]>((list, line) => {
      const colon = line.indexOf(":");
      const field = colon > 0 ? LABELS[line.slice(0, colon).trim().toLowerCase()] : undefined;
      const last = list.at(-1);
      if (field && last) return [...list.slice(0, -1), { ...last, [field]: line.slice(colon + 1).trim(), source: last.source || line }];
      if (line.length > HEADING_MAX || line.endsWith(".")) return list;
      return [...list, { clause: line, preferred: "", fallback: "", never: "", sample: "", source: "" }];
    }, []);
  return { rules: rules.filter((r) => r.source), leftOut: [] };
}
