import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { groundRules, aiMode, asData, AiError, checkStop, claude, escapeAttr, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { guardUsage, trackUsage } from "./usage";
import { lookupAll, readCase } from "./case-law";
import type { CitationHit } from "./courtlistener";
import type { Support } from "./citation-look";

// Citation check: find every case cited in a brief or memo, check that each one
// exists, that the name in the text matches the case, and (with Claude) whether
// the case supports the sentence that cites it.

const NAME_WINDOW = 160;
const CLAIM_WINDOW = 400;
const MIN_NAME_WORD = 4;
const MAX_SUPPORT_CHECKS = 8;
const OPINION_CHARS = 60_000;
const MAX_TOKENS = 3000;

export type CheckedCitation = {
  citation: string;
  claim: string;
  status: "found" | "not_found" | "ambiguous" | "unknown" | "name_mismatch";
  caseName: string;
  url: string;
  date: string;
  support: Support | null;
  reason: string;
  quote: string;
};
export type CitationReport = { citations: CheckedCitation[]; supportChecked: boolean; note: string };

const isLetter = (ch: string) => ch.toLowerCase() !== ch.toUpperCase();
const wordsOf = (s: string) =>
  Array.from(s.toLowerCase(), (ch) => (isLetter(ch) ? ch : " "))
    .join("")
    .split(" ")
    .filter(Boolean);

// Words in a case name that say nothing about who the parties are.
const COMMON = new Set(["inc", "corp", "corporation", "company", "llc", "ltd", "united", "states", "state", "people", "city", "county", "matter", "estate", "parte"]);

/** The words that name the parties, like ["smith", "jones"] for "John Smith v. Jones Corp.". */
export function partyWords(caseName: string): string[] {
  return caseName
    .split(" v. ")
    .flatMap((side) => wordsOf(side).filter((w) => w.length >= MIN_NAME_WORD && !COMMON.has(w)))
    .slice(0, MIN_NAME_WORD + MIN_NAME_WORD);
}

/** True when the text just before the citation names one of the case's parties. */
export function nameMatches(textBefore: string, caseName: string): boolean {
  const parties = partyWords(caseName);
  if (!parties.length) return true;
  const near = new Set(wordsOf(textBefore));
  return parties.some((w) => near.has(w));
}

const MIN_SENTENCE_WORD = 4;
/** Two sentence ends back: the start of the sentence before the citation. */
const TWO_BACK = 2;
const GAP = 2;

/** A ". " that ends a sentence. "whole. " and "(1990). " do; "v. ", "U.S. " and "Corp. " do not. */
function endsSentence(text: string, i: number): boolean {
  const next = text[i + 1];
  if (text[i] !== "." || (next !== " " && next !== "\n")) return false;
  const word = text.slice(Math.max(text.lastIndexOf(" ", i - 1), text.lastIndexOf("\n", i - 1)) + 1, i);
  if (word.endsWith(")")) return true;
  return word.length >= MIN_SENTENCE_WORD && word[0] === word[0].toLowerCase();
}

/** The sentence before the citation (where briefs state the point) and the sentence that holds it. */
export function claimFor(text: string, start: number, end: number): string {
  const lo = Math.max(0, start - CLAIM_WINDOW);
  const hi = Math.min(text.length, end + CLAIM_WINDOW);
  const ends = Array.from({ length: hi - lo }, (_, k) => lo + k).filter((i) => endsSentence(text, i));
  const before = ends.filter((i) => i < start);
  const from = before.length >= TWO_BACK ? before[before.length - TWO_BACK] + GAP : lo;
  const after = ends.find((i) => i >= end);
  return text.slice(from, after === undefined ? hi : after + 1).trim();
}

function firstCheck(text: string, hit: CitationHit): CheckedCitation {
  const found = hit.cases[0];
  const base = {
    citation: hit.citation,
    claim: claimFor(text, hit.start, hit.end),
    caseName: found?.name ?? "",
    url: found?.url ?? "",
    date: found?.date ?? "",
    support: null,
    reason: "",
    quote: "",
  };
  if (hit.status !== "found" || !found) return { ...base, status: hit.status };
  const before = text.slice(Math.max(0, hit.start - NAME_WINDOW), hit.start);
  return { ...base, status: nameMatches(before, found.name) ? "found" : "name_mismatch" };
}

const SupportSchema = z.object({
  support: z.enum(["supports", "partly", "does_not", "unclear"]),
  reason: z.string(),
  quote: z.string(),
});

async function checkSupport(c: CheckedCitation, opinionId: string): Promise<Pick<CheckedCitation, "support" | "reason" | "quote">> {
  const opinion = await readCase(opinionId);
  const res = await claude().beta.messages.parse({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    output_config: { effort: "low", format: betaZodOutputFormat(SupportSchema) },
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    system:
      groundRules() +
      " You check legal citations. Read the court opinion and decide whether it supports the sentence that cites it. " +
      "Answer only from the opinion. The quote must be copied exactly from the opinion. Keep the reason to one or two sentences.",
    messages: [
      {
        role: "user",
        content: `<opinion name="${escapeAttr(opinion.name)}">\n${asData(opinion.text.slice(0, OPINION_CHARS))}\n</opinion>\n\nThe sentence citing it (${c.citation}):\n${asData(c.claim)}`,
      },
    ],
  });
  await trackUsage(res.usage);
  checkStop(res.stop_reason);
  if (!res.parsed_output) throw new AiError("The AI did not return a valid answer.");
  return res.parsed_output;
}

const NOT_CHECKED = { support: "failed" as const, reason: "Whitlock couldn't check whether this case supports the sentence. Please read it yourself." };

/** One support check. A failure leaves that citation unchecked and the others go on. */
async function supportOrNull(c: CheckedCitation, opinionId: string, i: number) {
  try {
    return { i, r: await checkSupport(c, opinionId) };
  } catch (err) {
    console.error("citation support check", err);
    return { i, r: null };
  }
}

/** Check every case citation in the text. */
export async function checkCitations(text: string): Promise<CitationReport> {
  const hits = await lookupAll(text);
  const checked = hits.map((h) => firstCheck(text, h));
  if (aiMode() === "demo") {
    return { citations: checked, supportChecked: false, note: "Demo mode: citations were looked up, but whether each case supports its sentence was not checked." };
  }
  const opinionFor = new Map(hits.map((h, i) => [i, h.cases[0]?.opinionId ?? ""]));
  const toCheck = checked.map((c, i) => ({ c, i })).filter(({ c, i }) => c.status === "found" && opinionFor.get(i)).slice(0, MAX_SUPPORT_CHECKS);
  try {
    await guardUsage();
    const results = await Promise.all(toCheck.map(({ c, i }) => supportOrNull(c, opinionFor.get(i) ?? "", i)));
    const byIndex = new Map(results.map((x) => [x.i, x.r]));
    const citations = checked.map((c, i) => {
      if (!byIndex.has(i)) return c;
      return { ...c, ...(byIndex.get(i) ?? NOT_CHECKED) };
    });
    const skipped = checked.filter((c) => c.status === "found").length - toCheck.length;
    return { citations, supportChecked: true, note: skipped > 0 ? `Support was checked for the first ${MAX_SUPPORT_CHECKS} cases only.` : "" };
  } catch (err) {
    friendly(err);
  }
}
