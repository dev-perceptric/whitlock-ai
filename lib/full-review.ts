import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AiError, aiMode, checkStop, claude, escapeAttr, FALLBACK_BETA, friendly, MODEL } from "./ai";
import type { Db } from "./db";
import { firmNote, withFirm } from "./firm-profile";
import { fitParagraphs, reviewDocument } from "./playbook-ai";
import { usuallySkipped } from "./playbook-choices";
import { getPlaybook, listPlaybooks, type Playbook, type RuleResult } from "./playbooks";
import { proofread, type ProofIssue } from "./proofread";
import { plannedEdit, type PlannedEdit } from "./redline";
import { locate } from "./textmatch";
import { guardUsage, trackUsage } from "./usage";

// One click: the firm's playbook for this contract type, a risk review from the client's side,
// and a proofread. Everything comes back in one list, most important first.

export const SEVERITIES = ["high", "medium", "low"] as const;
export type Severity = (typeof SEVERITIES)[number];
export type IssueSource = "playbook" | "risk" | "proofread";

export type Issue = {
  id: string;
  source: IssueSource;
  severity: Severity;
  title: string;
  quote: string;
  reason: string;
  /** Our position, for the issues list: the playbook's preferred position, or the fix. */
  position: string;
  edit: PlannedEdit | null;
  /** Index of the paragraph the issue is in, or -1. */
  paragraph: number;
  ruleId: string | null;
  usuallySkipped?: boolean;
};

export type FullReview = { issues: Issue[]; playbook: { id: string; name: string } | null };

const MAX_TOKENS = 16000;
const MAX_PROMPT_CHARS = 500_000;
const QUOTE_MAX = 400;
const MAX_RISKS = 30;

const rank = (s: Severity) => SEVERITIES.indexOf(s);
const PLAYBOOK_SEVERITY: Record<string, Severity | null> = { fails: "high", missing: "medium", unchecked: "medium", fallback: "low", meets: null };
const PROOF_SEVERITY: Record<ProofIssue["kind"], Severity> = {
  cross_reference: "medium",
  number_mismatch: "medium",
  missing_exhibit: "medium",
  party_name: "low",
  undefined_term: "low",
  unused_term: "low",
  numbering: "low",
};
const PROOF_TITLE: Record<ProofIssue["kind"], string> = {
  cross_reference: "Broken cross-reference",
  number_mismatch: "Numbers do not match",
  missing_exhibit: "Missing exhibit",
  party_name: "Party name",
  undefined_term: "Undefined term",
  unused_term: "Unused defined term",
  numbering: "Section numbering",
};

// Anything between words. Splits "Acme_NDA-final.docx" into "Acme", "NDA", "final" and "docx"; never splits "Agenda".
// https://regex101.com/?regex=%5B%5E%5Cp%7BL%7D%5Cp%7BN%7D%5D%2B&flags=gu&testString=Acme_NDA-final.docx
const NOT_WORD_RE = /[^\p{L}\p{N}]+/u;
/** Words that say nothing about the type: "Release Agreement" is a release. */
const ANY_CONTRACT = new Set(["agreement", "agreements", "contract", "contracts", "the", "a", "of"]);
const typeWords = (s: string) => s.toLowerCase().split(NOT_WORD_RE).filter((w) => w && !ANY_CONTRACT.has(w));
/** Whether these words are in the text, whole and in this order. */
const hasWords = (text: string[], words: string[]) => words.length > 0 && ` ${text.join(" ")} `.includes(` ${words.join(" ")} `);

/** The playbook whose contract type fits best. The file's type counts before its name, and the closest match wins. */
export function matchPlaybook<P extends { contract_type: string }>(playbooks: P[], docType: string, filename: string): P | null {
  const type = typeWords(docType);
  const name = typeWords(filename);
  const ranked = playbooks.flatMap((p) => {
    const words = typeWords(p.contract_type);
    if (hasWords(type, words) || hasWords(words, type)) return [{ p, by: 0, gap: Math.abs(type.length - words.length) }];
    return hasWords(name, words) ? [{ p, by: 1, gap: name.length - words.length }] : [];
  });
  return ranked.sort((a, b) => a.by - b.by || a.gap - b.gap)[0]?.p ?? null;
}

/** The playbook for this file: the one picked, or the one whose contract type matches the file's type or name. */
export async function pickPlaybook(db: Db, playbookId: string | null, docType: string, filename: string): Promise<Playbook | null> {
  if (playbookId) return getPlaybook(db, playbookId);
  const match = matchPlaybook(await listPlaybooks(db), docType, filename);
  return match ? getPlaybook(db, match.id) : null;
}

const where = (paragraphs: string[], text: string) => (text ? paragraphs.findIndex((p) => !!locate(p, text)) : -1);

function fromPlaybook(results: (RuleResult & { usuallySkipped?: boolean })[], pb: Playbook, paragraphs: string[]): Issue[] {
  return results
    .map((r) => ({ r, severity: PLAYBOOK_SEVERITY[r.status] }))
    .filter((x): x is { r: RuleResult & { usuallySkipped?: boolean }; severity: Severity } => !!x.severity)
    .map(({ r, severity }) => {
      const rule = pb.rules.find((x) => x.id === r.ruleId);
      return {
        id: `pb-${r.ruleId}`,
        source: "playbook" as const,
        severity,
        title: r.status === "missing" ? `${r.clause}: missing` : r.status === "unchecked" ? `${r.clause}: needs review` : r.clause,
        quote: r.quote,
        reason: r.reason,
        position: rule?.preferred || rule?.sample || "",
        edit: r.edit,
        paragraph: r.edit?.paragraph ?? where(paragraphs, r.edit?.find || r.quote),
        ruleId: r.ruleId,
        usuallySkipped: r.usuallySkipped,
      };
    });
}

function fromProofread(found: ProofIssue[], paragraphs: string[]): Issue[] {
  return found.map((p, k) => ({
    id: `pr-${k}`,
    source: "proofread" as const,
    severity: PROOF_SEVERITY[p.kind],
    title: PROOF_TITLE[p.kind],
    quote: p.quote,
    reason: p.message,
    position: p.edit?.replace ?? "",
    edit: p.edit ? plannedEdit(paragraphs, { find: p.edit.find, replace: p.edit.replace, reason: p.message, paragraph: p.paragraph }) : null,
    paragraph: p.paragraph,
    ruleId: null,
  }));
}

// ---------------------------------------------------------------------------
// Risk review
// ---------------------------------------------------------------------------

const RiskSchema = z.object({
  issues: z.array(
    z.object({
      title: z.string().describe("A few words naming the risk."),
      severity: z.enum(SEVERITIES),
      quote: z.string().describe("The exact text of the risky clause, copied from ONE paragraph."),
      reason: z.string().describe("Why it is a risk for the firm's client, in one or two sentences."),
      n: z.number().int().describe("The n of the paragraph that `find` is in, or the quote when there is no edit."),
      find: z.string().describe("Exact text copied from ONE paragraph to change. Empty if no edit."),
      replace: z.string().describe("The new text for that span, protecting the client. Empty if no edit."),
    }),
  ),
});

type Risk = z.infer<typeof RiskSchema>["issues"][number];

async function claudeRisks(filename: string, paragraphs: string[], labels: string[]): Promise<Risk[]> {
  const { text: numbered, leftOut } = fitParagraphs(paragraphs, MAX_PROMPT_CHARS, labels);
  const side = (await firmNote()).side;
  try {
    await guardUsage();
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: "high", format: betaZodOutputFormat(RiskSchema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: await withFirm(
        `You are a careful lawyer reviewing a contract for the firm's client${side ? `, the ${side}` : ""}. ` +
          "List the clauses that put the client at risk or are unusual against market practice, most serious first. " +
          "Do not list typos or numbering; another check covers those. Quotes and `find` text must be copied character for character from a single paragraph. " +
          "Suggest the smallest edit that protects the client.",
      ),
      messages: [{ role: "user", content: `<document name="${escapeAttr(filename)}">\n${numbered}\n</document>` }],
    });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    if (!res.parsed_output) throw new AiError("The AI did not return a valid risk review.");
    const unread = leftOut
      ? [{ title: "Part of this contract was not read", severity: "high" as const, n: 0, quote: "", reason: `This contract is very long, and its last ${leftOut} paragraphs did not fit in this check. Please read those yourself.`, find: "", replace: "" }]
      : [];
    return [...unread, ...res.parsed_output.issues.slice(0, MAX_RISKS)];
  } catch (err) {
    friendly(err);
  }
}

/** Demo: words that usually mean risk, with a fix. */
const DEMO_RISKS: { words: string; title: string; severity: Severity; reason: string; replace: string }[] = [
  { words: "in perpetuity", title: "No end date", severity: "high", reason: "Obligations that never end are hard to manage and rarely market.", replace: "for two (2) years" },
  { words: "never expire", title: "No end date", severity: "high", reason: "Obligations that never end are hard to manage and rarely market.", replace: "expire two (2) years after disclosure" },
  { words: "unlimited liability", title: "Uncapped liability", severity: "high", reason: "Liability with no cap exposes the client to any loss.", replace: "liability capped at the fees paid in the prior twelve (12) months" },
  { words: "sole discretion", title: "One-sided discretion", severity: "medium", reason: "The other side can decide alone, with no standard to meet.", replace: "reasonable discretion" },
  { words: "renews automatically", title: "Automatic renewal", severity: "medium", reason: "The contract renews unless someone gives notice in time.", replace: "may be renewed by written agreement" },
  { words: "any and all", title: "Broad indemnity", severity: "medium", reason: "Covers every claim, including ones the client did not cause.", replace: "third-party" },
  { words: "liquidated damages", title: "Liquidated damages", severity: "medium", reason: "A fixed payment is due whatever the real loss.", replace: "actual damages" },
];
const DEMO_NOTE = " (Demo mode: found by keywords.)";

function demoRisks(paragraphs: string[]): Risk[] {
  return DEMO_RISKS.flatMap((d) => {
    const i = paragraphs.findIndex((p) => p.toLowerCase().includes(d.words));
    if (i < 0) return [];
    const para = paragraphs[i];
    const at = para.toLowerCase().indexOf(d.words);
    const find = para.slice(at, at + d.words.length);
    return [{ title: d.title, severity: d.severity, n: i + 1, quote: para.trim().slice(0, QUOTE_MAX), reason: d.reason + DEMO_NOTE, find, replace: d.replace }];
  });
}

async function riskIssues(filename: string, paragraphs: string[], labels: string[]): Promise<Issue[]> {
  const risks = aiMode() === "demo" ? demoRisks(paragraphs) : await claudeRisks(filename, paragraphs, labels);
  return risks.map((r, k) => {
    const wantsEdit = !!r.find.trim() && r.find !== r.replace;
    const edit = wantsEdit ? plannedEdit(paragraphs, { find: r.find, replace: r.replace, reason: `${r.title}: ${r.reason}`, paragraph: r.n - 1 }) : null;
    return {
      id: `rk-${k}`,
      source: "risk" as const,
      severity: r.severity,
      title: r.title,
      quote: r.quote,
      reason: r.reason,
      position: r.replace,
      edit,
      paragraph: edit?.paragraph ?? where(paragraphs, r.quote),
      ruleId: null,
    };
  });
}

const unreadIssue = (reason: string): Issue => ({ id: "unread", source: "risk", severity: "medium", title: "Part of this file was not read", quote: "", reason, position: "", edit: null, paragraph: 0, ruleId: null });

/** Run all three checks at once and merge them, most important first, then in document order. */
export async function fullReview(
  paragraphs: string[],
  filename: string,
  pb: Playbook | null,
  loadStats: () => Promise<Record<string, { accepted: number; skipped: number }>>,
  /** What in the file could not be read, from `readDocx`. */
  unread = "",
  /** The automatic clause number of each paragraph. */
  labels: string[] = [],
): Promise<FullReview> {
  const [playbook, risks] = await Promise.all([
    pb ? reviewDocument(pb.rules.map((r) => ({ ...r, id: r.id ?? "" })), filename, paragraphs, { labels }) : Promise.resolve([]),
    riskIssues(filename, paragraphs, labels),
  ]);
  const stats = pb ? await loadStats() : {};
  const marked = playbook.map((r) => ({ ...r, usuallySkipped: usuallySkipped(stats[r.ruleId]) }));
  const issues = [...(unread ? [unreadIssue(unread)] : []), ...(pb ? fromPlaybook(marked, pb, paragraphs) : []), ...risks, ...fromProofread(proofread(paragraphs, labels), paragraphs)];
  const order = (i: Issue) => (i.paragraph < 0 ? Number.MAX_SAFE_INTEGER : i.paragraph);
  return {
    issues: issues.sort((a, b) => rank(a.severity) - rank(b.severity) || Number(!!a.usuallySkipped) - Number(!!b.usuallySkipped) || order(a) - order(b)),
    playbook: pb ? { id: pb.id, name: pb.name } : null,
  };
}

export async function saveFullReview(
  db: Db,
  orgId: string,
  userId: string,
  doc: { id: string | null; filename: string },
  review: FullReview,
): Promise<string> {
  const r = await db.query<{ id: string }>(
    "INSERT INTO full_reviews (org_id, document_id, filename, playbook_id, playbook, created_by, issues) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id",
    [orgId, doc.id, doc.filename, review.playbook?.id ?? null, review.playbook?.name ?? "", userId, JSON.stringify(review.issues)],
  );
  return r.rows[0].id;
}

export type SavedReview = { id: string; document_id: string | null; filename: string; playbook: string; created_by: string | null; issues: Issue[]; created_at: Date };

export async function getFullReview(db: Db, id: string): Promise<SavedReview | null> {
  const r = await db.query<SavedReview>("SELECT id, document_id, filename, playbook, created_by, issues, created_at FROM full_reviews WHERE id = $1", [id]);
  return r.rows[0] ?? null;
}
