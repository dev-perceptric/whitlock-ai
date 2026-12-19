import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AiError, aiMode, checkStop, claude, escapeAttr, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { guardUsage, trackUsage } from "./usage";
import { snapFind } from "./textmatch";
import { bestParagraph, demoRule } from "./demo-match";
import { STATUSES, type Rule, type RuleResult, type RuleStatus } from "./playbooks";
import { withFirm } from "./firm-profile";

const MAX_TOKENS = 16000;
const MAX_DOC_CHARS = 120_000;
const MAX_PROMPT_CHARS = 300_000;
const QUOTE_MAX = 400;
const DEMO_NOTE = "Demo mode: matched by keywords. With an API key, Whitlock reads the clause.";

// ---------------------------------------------------------------------------
// Draft a playbook from example contracts
// ---------------------------------------------------------------------------

export type ExampleDoc = { id: string; filename: string; pages: string[] };
export type DraftRule = Rule & { sources: { documentId: string; filename: string; quote: string }[] };

const DraftSchema = z.object({
  rules: z
    .array(
      z.object({
        clause: z.string().describe("Short clause name, like \"Term of confidentiality\"."),
        preferred: z.string().describe("The position the firm agreed to most often, in one or two sentences."),
        fallback: z.string().describe("A less favorable position the firm still accepted, or empty if none was seen."),
        never: z.string().describe("A position the firm never accepted in these contracts, or empty if unclear."),
        sample: z.string().describe("Sample clause wording copied from the contract that best shows the preferred position."),
        sources: z
          .array(z.object({ doc: z.number().int().describe("The n of the example contract."), quote: z.string().describe("Exact sentence copied from that contract.") }))
          .describe("Where the position was seen."),
      }),
    )
    .describe("One rule per clause that matters for this contract type, most important first."),
});

export async function draftRules(contractType: string, docs: ExampleDoc[]): Promise<DraftRule[]> {
  return aiMode() === "demo" ? demoDraft(docs) : claudeDraft(contractType, docs);
}

async function claudeDraft(contractType: string, docs: ExampleDoc[]): Promise<DraftRule[]> {
  const perDoc = Math.floor(MAX_PROMPT_CHARS / Math.max(docs.length, 1));
  const body = docs
    .map((d, i) => `<contract n="${i + 1}" name="${escapeAttr(d.filename)}">\n${d.pages.join("\n").slice(0, Math.min(perDoc, MAX_DOC_CHARS))}\n</contract>`)
    .join("\n\n");
  try {
    await guardUsage();
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: "high", format: betaZodOutputFormat(DraftSchema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: await withFirm(
        "You are a senior lawyer writing a negotiation playbook from contracts the firm has signed. " +
        "For each clause that matters, state the position the firm usually agreed to, a fallback it accepted, and what it never accepted. " +
        "Base every rule on the contracts given. Quotes must be copied exactly."),
      messages: [{ role: "user", content: `Contract type: ${contractType || "not given"}\n\n${body}\n\nWrite the playbook rules.` }],
    });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    if (!res.parsed_output) throw new AiError("The AI did not return a valid playbook.");
    return res.parsed_output.rules.map((r) => ({
      clause: r.clause,
      preferred: r.preferred,
      fallback: r.fallback,
      never: r.never,
      sample: r.sample,
      sources: r.sources
        .filter((s) => s.doc >= 1 && s.doc <= docs.length)
        .map((s) => ({ documentId: docs[s.doc - 1].id, filename: docs[s.doc - 1].filename, quote: s.quote })),
    }));
  } catch (err) {
    friendly(err);
  }
}

const DEMO_CLAUSES = ["Term", "Confidential information", "Governing law", "Limitation of liability", "Termination", "Non-solicitation"];

function demoDraft(docs: ExampleDoc[]): DraftRule[] {
  return DEMO_CLAUSES.map((clause) => {
    const sources = docs
      .map((d) => ({ d, hit: bestParagraph(d.pages.join("\n").split("\n"), clause) }))
      .filter((x) => x.hit)
      .map((x) => ({ documentId: x.d.id, filename: x.d.filename, quote: x.hit ?? "" }));
    const sample = sources[0]?.quote ?? "";
    return { clause, preferred: sample ? `As in the signed contracts: ${sample.slice(0, QUOTE_MAX)}` : "", fallback: "", never: "", sample, sources };
  }).filter((r) => r.sources.length);
}

// ---------------------------------------------------------------------------
// Check a document against a playbook
// ---------------------------------------------------------------------------

const ReviewSchema = z.object({
  results: z.array(
    z.object({
      rule: z.number().int().describe("The n of the rule."),
      status: z.enum(STATUSES).describe("meets the preferred position, matches the fallback, fails (worse than the fallback or never OK), or missing."),
      quote: z.string().describe("The exact text of the clause from the document, copied from ONE paragraph. Empty if missing."),
      reason: z.string().describe("One or two sentences a partner can read quickly."),
      find: z.string().describe("For fails or missing: exact text copied from ONE paragraph to change. Empty if no edit."),
      replace: z.string().describe("The new text for that span, in the firm's preferred position. Empty if no edit."),
    }),
  ),
});

function rulesBlock(rules: Rule[]): string {
  return rules
    .map(
      (r, i) =>
        `<rule n="${i + 1}" clause="${escapeAttr(r.clause)}">\nPreferred: ${r.preferred || "-"}\nFallback: ${r.fallback || "-"}\nNever OK: ${r.never || "-"}${r.sample ? `\nSample wording: ${r.sample}` : ""}\n</rule>`,
    )
    .join("\n");
}

/** Check each rule against the document's paragraphs. Suggested edits are snapped to the document's own text. */
export async function reviewDocument(rules: (Rule & { id: string })[], filename: string, paragraphs: string[]): Promise<RuleResult[]> {
  const raw = aiMode() === "demo" ? demoReview(rules, paragraphs) : await claudeReview(rules, filename, paragraphs);
  return rules.map((rule, i) => {
    const r = raw.find((x) => x.rule === i + 1);
    if (!r) return { ruleId: rule.id, clause: rule.clause, status: "missing" as RuleStatus, quote: "", reason: "Not checked.", edit: null };
    const needsEdit = (r.status === "fails" || r.status === "missing") && r.find.trim() && r.replace !== r.find;
    const find = needsEdit ? snapFind(paragraphs, r.find) : null;
    return {
      ruleId: rule.id,
      clause: rule.clause,
      status: r.status,
      quote: r.quote,
      reason: r.reason,
      edit: needsEdit ? { find: find ?? r.find, replace: r.replace, reason: `${rule.clause}: ${r.reason}`, found: !!find } : null,
    };
  });
}

type RawResult = z.infer<typeof ReviewSchema>["results"][number];

async function claudeReview(rules: Rule[], filename: string, paragraphs: string[]): Promise<RawResult[]> {
  const numbered = paragraphs
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.trim())
    .map(({ p, i }) => `<p n="${i + 1}">${p}</p>`)
    .join("\n")
    .slice(0, MAX_PROMPT_CHARS);
  try {
    await guardUsage();
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: "high", format: betaZodOutputFormat(ReviewSchema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: await withFirm(
        "You are a careful lawyer checking a contract against the firm's playbook. Give one result for every rule. " +
        "Quotes and `find` text must be copied character for character from a single paragraph. " +
        "For a failing or missing clause, propose the smallest edit that brings it to the preferred position, using the sample wording when it fits."),
      messages: [{ role: "user", content: `<playbook>\n${rulesBlock(rules)}\n</playbook>\n\n<document name="${escapeAttr(filename)}">\n${numbered}\n</document>` }],
    });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    if (!res.parsed_output) throw new AiError("The AI did not return a valid review.");
    return res.parsed_output.results;
  } catch (err) {
    friendly(err);
  }
}

/** Demo: a clause is found by its name. It fails when every key word of the "never" text appears in it. */
function demoReview(rules: Rule[], paragraphs: string[]): RawResult[] {
  return rules.map((rule, i) => {
    const { status, paragraph: para } = demoRule(paragraphs, rule.clause, rule.never);
    if (status === "missing") return { rule: i + 1, status, quote: "", reason: DEMO_NOTE, find: "", replace: "" };
    const fails = status === "fails";
    return {
      rule: i + 1,
      status: fails ? "fails" : "meets",
      quote: para.slice(0, QUOTE_MAX),
      reason: DEMO_NOTE,
      find: fails && rule.sample ? para : "",
      replace: fails && rule.sample ? rule.sample : "",
    };
  });
}
