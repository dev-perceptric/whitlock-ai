import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { asData, AiError, aiMode, checkStop, claude, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { visibleDocSql } from "./access";
import type { Db } from "./db";
import { BAD_REQUEST, FORBIDDEN, HttpError, notFound, str } from "./errors";
import { guardUsage, trackUsage } from "./usage";
import { withFirm } from "./firm-profile";
import { stems } from "./demo-match";

// The firm's own forms (its NDA, MSA, engagement letter), one per contract type.
// A review can set the other side's paper next to the firm's form, clause by clause.

export type StandardForm = {
  id: string;
  /** The file, its name and its Vault are null when the reader can't open it. */
  document_id: string | null;
  contract_type: string;
  notes: string;
  filename: string | null;
  vault_id: string | null;
  author: string | null;
  created_at: Date;
};

const TYPE_MAX = 80;
const NOTES_MAX = 500;
const MAX_TOKENS = 16000;
const MAX_DOC_CHARS = 150_000;
const QUOTE_MAX = 600;
const MAX_EXTRA = 10;
/** Demo matching: shares of shared word stems that count as the same or a changed clause. */
const SAME_SHARE = 0.8;
const CHANGED_SHARE = 0.25;
/** Demo: a paragraph shorter than this is treated as a heading and skipped. */
const MIN_CLAUSE_CHARS = 60;
const NAME_WORDS = 6;

/** The firm's forms, as this person sees them. `userId` is null for the firm's own export, which names every file. */
export async function listForms(db: Db, userId: string | null): Promise<StandardForm[]> {
  const r = await db.query<StandardForm>(
    `SELECT f.id, d.id AS document_id, f.contract_type, f.notes, d.filename, d.vault_id, u.name AS author, f.created_at
       FROM standard_forms f LEFT JOIN documents d ON d.id = f.document_id AND ${visibleDocSql("d", "$1")} LEFT JOIN users u ON u.id = f.created_by
      ORDER BY lower(f.contract_type)`,
    [userId],
  );
  return r.rows;
}

/** A form this person can open. */
export async function getForm(db: Db, userId: string, id: string): Promise<StandardForm & { document_id: string }> {
  const form = (await listForms(db, userId)).find((f) => f.id === id);
  if (!form) throw notFound("Standard form");
  if (!form.document_id) throw new HttpError(FORBIDDEN, "This form is in a Vault you can't open. Please ask a firm admin for access.");
  return { ...form, document_id: form.document_id };
}

/** Mark a file as the firm's form for a contract type. A newer form for the same type replaces the old one. */
export async function markForm(db: Db, orgId: string, userId: string, documentId: string, body: Record<string, unknown>): Promise<string> {
  const contractType = str(body.contractType, "Contract type", TYPE_MAX);
  const notes = str(body.notes, "Notes", NOTES_MAX, false);
  const r = await db.query<{ id: string }>(
    `INSERT INTO standard_forms (org_id, document_id, contract_type, notes, created_by) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (org_id, lower(contract_type)) DO UPDATE SET document_id = $2, notes = $4, created_by = $5, created_at = now()
     RETURNING id`,
    [orgId, documentId, contractType, notes, userId],
  );
  return r.rows[0].id;
}

export async function removeForm(db: Db, id: string): Promise<string> {
  const r = await db.query<{ contract_type: string }>("DELETE FROM standard_forms WHERE id = $1 RETURNING contract_type", [id]);
  if (!r.rows[0]) throw notFound("Standard form");
  return r.rows[0].contract_type;
}

// ---------------------------------------------------------------------------
// Compare a document with a form
// ---------------------------------------------------------------------------

export const DIFFERENCES = ["same", "changed", "only_ours", "only_theirs"] as const;
export type Difference = (typeof DIFFERENCES)[number];
export type ClauseCompare = { clause: string; ours: string; theirs: string; difference: Difference; note: string };

const CompareSchema = z.object({
  clauses: z.array(
    z.object({
      clause: z.string().describe("Short clause name, like \"Term of confidentiality\"."),
      ours: z.string().describe("The firm's form wording for this clause, copied exactly. Empty if the form has no such clause."),
      theirs: z.string().describe("The other document's wording for this clause, copied exactly. Empty if it has no such clause."),
      difference: z.enum(DIFFERENCES).describe("same meaning, changed meaning, only in our form, or only in theirs."),
      note: z.string().describe("For changed or missing clauses: what the change means for the firm's client, in one or two sentences."),
    }),
  ),
});

export async function compareWithForm(form: { filename: string; paragraphs: string[] }, doc: { filename: string; paragraphs: string[] }): Promise<ClauseCompare[]> {
  if (!doc.paragraphs.some((p) => p.trim())) throw new HttpError(BAD_REQUEST, "This file has no text to compare.");
  return aiMode() === "demo" ? demoCompare(form.paragraphs, doc.paragraphs) : claudeCompare(form, doc);
}

const whole = (paragraphs: string[]) => paragraphs.filter((p) => p.trim()).join("\n");

/** Says so when a file is too long to compare whole. */
export const cutNote = (what: string, paragraphs: string[]): string =>
  aiMode() !== "demo" && whole(paragraphs).length > MAX_DOC_CHARS ? `Whitlock compared only the first ${Math.round((MAX_DOC_CHARS / whole(paragraphs).length) * 100)}% of ${what}, because it's very long. Please check the rest yourself.` : "";

async function claudeCompare(form: { filename: string; paragraphs: string[] }, doc: { filename: string; paragraphs: string[] }): Promise<ClauseCompare[]> {
  const text = (ps: string[]) => whole(ps).slice(0, MAX_DOC_CHARS);
  try {
    await guardUsage();
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: "high", format: betaZodOutputFormat(CompareSchema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: await withFirm(
        "You compare the other side's contract with the firm's standard form, clause by clause, in the order of the firm's form. " +
          "Match clauses by what they do, not by their numbers or headings. Copy wording exactly. " +
          "List clauses that only one side has. Notes explain what a change means for the firm's client.",
      ),
      messages: [{ role: "user", content: `<our_form>\n${asData(text(form.paragraphs))}\n</our_form>\n\n<their_document>\n${asData(text(doc.paragraphs))}\n</their_document>` }],
    });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    if (!res.parsed_output) throw new AiError("The AI did not return a valid comparison.");
    return res.parsed_output.clauses;
  } catch (err) {
    friendly(err);
  }
}

const NUMBERING = new Set(Array.from("0123456789.()[] "));

/** The clause without its number: "2. Term. The ..." becomes "Term. The ...". */
function unnumbered(p: string): string {
  const skip = Array.from(p).findIndex((ch) => !NUMBERING.has(ch));
  return skip < 0 ? "" : p.slice(skip);
}

/** The clause heading: "Term" in "2. Term. The obligations ...", or its first words. */
function clauseName(p: string): string {
  const body = unnumbered(p);
  const head = body.split(". ")[0];
  return head.split(" ").length <= NAME_WORDS ? head : body.split(" ").slice(0, NAME_WORDS).join(" ");
}

function overlap(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const shared = a.filter((w) => b.includes(w)).length;
  return shared / Math.max(a.length, b.length);
}

/** Demo: pairs each clause of the form with theirs by heading first, then by shared words. */
export function demoCompare(ours: string[], theirs: string[]): ClauseCompare[] {
  const mine = ours.map((p) => p.trim()).filter((p) => p.length >= MIN_CLAUSE_CHARS);
  const other = theirs.map((p) => p.trim()).filter((p) => p.length >= MIN_CLAUSE_CHARS);
  const otherInfo = other.map((p) => ({ words: stems(unnumbered(p)), head: stems(clauseName(p)).join(" ") }));
  const info = mine.map((p) => ({ p, words: stems(unnumbered(p)), head: stems(clauseName(p)).join(" ") }));
  // First pair clauses with the same heading, then pair the rest by shared words. Each of their clauses is used once.
  const byHead = info.map((m) => (m.head ? otherInfo.findIndex((o) => o.head === m.head) : -1));
  const taken = new Set(byHead.filter((i) => i >= 0));
  const paired = info.map((m, k) => {
    if (byHead[k] >= 0) return { p: m.p, best: { i: byHead[k], share: overlap(m.words, otherInfo[byHead[k]].words) }, matched: true };
    const best = otherInfo
      .map((o, i) => ({ i, share: taken.has(i) ? 0 : overlap(m.words, o.words) }))
      .reduce((a, b) => (b.share > a.share ? b : a), { i: -1, share: 0 });
    const matched = best.share >= CHANGED_SHARE;
    if (matched) taken.add(best.i);
    return { p: m.p, best, matched };
  });
  const used = new Set(paired.filter((x) => x.matched).map((x) => x.best.i));
  const rows: ClauseCompare[] = paired.map(({ p, best, matched }) => {
    const difference: Difference = [
      { when: best.share >= SAME_SHARE, difference: "same" as Difference },
      { when: matched, difference: "changed" as Difference },
    ].find((l) => l.when)?.difference ?? "only_ours";
    const note = { same: "", changed: "Demo mode: the wording differs. With an API key, Whitlock explains what changed.", only_ours: "Their document has no matching clause.", only_theirs: "" }[difference];
    return { clause: clauseName(p), ours: p.slice(0, QUOTE_MAX), theirs: matched ? other[best.i].slice(0, QUOTE_MAX) : "", difference, note };
  });
  const extra = other
    .map((p, i) => ({ p, i }))
    .filter(({ i }) => !used.has(i))
    .slice(0, MAX_EXTRA)
    .map(({ p }) => ({ clause: clauseName(p), ours: "", theirs: p.slice(0, QUOTE_MAX), difference: "only_theirs" as Difference, note: "Not in our form." }));
  return [...rows, ...extra];
}
