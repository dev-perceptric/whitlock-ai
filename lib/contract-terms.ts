import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AiError, aiMode, asData, checkStop, claude, escapeAttr, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { visibleVaultSql } from "./access";
import { withOrg, type Db } from "./db";
import { BAD_REQUEST, HttpError, notFound } from "./errors";
import { withFirm } from "./firm-profile";
import { enqueue } from "./jobs";
import { guardUsage, inOrg, trackUsage } from "./usage";
import { numberAtEnd } from "./proofread";

// Signed contracts: key dates and obligations, each with its quote. A value a person fixed stays fixed.

export const TERM_KINDS = ["start", "end", "renewal", "notice", "payment", "obligation"] as const;
export type TermKind = (typeof TERM_KINDS)[number];

export type ExtractedTerm = { kind: TermKind; label: string; value: string; date: string; party: string; quote: string };
export type ContractTerm = {
  id: string;
  document_id: string;
  filename: string;
  vault_id: string;
  kind: TermKind;
  label: string;
  value: string;
  due_on: string | null;
  party: string;
  quote: string;
  edited_by: string | null;
};

const MAX_TOKENS = 8000;
const MAX_DOC_CHARS = 150_000;
const VALUE_MAX = 500;
const LABEL_MAX = 120;
const QUOTE_MAX = 600;
const MAX_TERMS = 40;
const MAX_OBLIGATIONS = 6;
const ISO_DATE = 10;
const MONTHS_IN_YEAR = 12;
const DAY = 86_400_000;

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

// A date written out. Matches "March 1, 2025", "1 March 2025" and "2025-03-01"; rejects "March 2025" and "1/3".
// https://regex101.com/?regex=(%3F%3A(%5BA-Z%5D%5Ba-z%5D%2B)%5Cs%2B(%5Cd%7B1%2C2%7D)%2C%3F%5Cs%2B(%5Cd%7B4%7D))%7C(%3F%3A(%5Cd%7B1%2C2%7D)%5Cs%2B(%5BA-Z%5D%5Ba-z%5D%2B)%2C%3F%5Cs%2B(%5Cd%7B4%7D))%7C(%5Cd%7B4%7D)-(%5Cd%7B2%7D)-(%5Cd%7B2%7D)&flags=g&testString=March%201%2C%202025%201%20March%202025%202025-03-01%20March%202025
const DATE_RE = /(?:([A-Z][a-z]+)\s+(\d{1,2}),?\s+(\d{4}))|(?:(\d{1,2})\s+([A-Z][a-z]+),?\s+(\d{4}))|(\d{4})-(\d{2})-(\d{2})/g;

// A length of time. Matches "two (2) years", "30 days" and "thirty (30) days"; rejects "two parties".
// https://regex101.com/?regex=(%3F%3A(%5Ba-z%5D%2B(%3F%3A-%5Ba-z%5D%2B)%3F)%5Cs%2B)%3F(%3F%3A%5C((%5Cd%2B)%5C)%7C(%5Cd%2B))%3F%5Cs*(day%7Cmonth%7Cyear)s%3F%5Cb&flags=gi&testString=two%20(2)%20years%2030%20days%20thirty%20(30)%20days
const PERIOD_RE = /(?:([a-z]+(?:-[a-z]+)?)\s+)?(?:\((\d+)\)|(\d+))?\s*(day|month|year)s?\b/gi;

const iso = (d: Date) => d.toISOString().slice(0, ISO_DATE);

function utcDate(year: number, month: number, day: number): Date | null {
  const d = new Date(Date.UTC(year, month, day));
  return d.getUTCMonth() === month && d.getUTCDate() === day ? d : null;
}

/** Every date written in the text, in order. */
export function findDates(text: string): Date[] {
  return Array.from(text.matchAll(DATE_RE))
    .map((m) => {
      if (m[7]) return utcDate(Number(m[7]), Number(m[8]) - 1, Number(m[9]));
      const monthName = (m[1] ?? m[5] ?? "").toLowerCase();
      const day = Number(m[2] ?? m[4]);
      const year = Number(m[3] ?? m[6]);
      const month = MONTHS.indexOf(monthName);
      return month < 0 ? null : utcDate(year, month, day);
    })
    .filter((d): d is Date => !!d);
}

type Period = { amount: number; unit: "day" | "month" | "year"; text: string; at: number };

/** Every length of time in the text: "two (2) years" is 2 years. */
function findPeriods(text: string): Period[] {
  return Array.from(text.matchAll(PERIOD_RE))
    .map((m) => {
      const digits = Number(m[2] ?? m[3] ?? Number.NaN);
      const start = (m.index ?? 0) + (m[1]?.length ?? 0);
      const words = m[1] ? numberAtEnd(text.slice(0, start)) : null;
      const amount = Number.isFinite(digits) ? digits : words?.value;
      const at = start - (words?.words.length ?? 0);
      const said = text.slice(at, (m.index ?? 0) + m[0].length).trim();
      return amount ? { amount, unit: m[4].toLowerCase() as Period["unit"], text: said, at: m.index ?? 0 } : null;
    })
    .filter((p): p is Period => !!p);
}

/** The first length of time in the text. */
export const findPeriod = (text: string): Period | null => findPeriods(text)[0] ?? null;

/** The length of time written closest to a word: "sixty (60) days" in "renews for one (1) year unless notice is given sixty (60) days before". */
function periodNear(text: string, word: string): Period | null {
  const at = text.toLowerCase().indexOf(word);
  const list = findPeriods(text);
  return list.reduce<Period | null>((best, p) => (!best || Math.abs(p.at - at) < Math.abs(best.at - at) ? p : best), null);
}

export function addPeriod(d: Date, p: { amount: number; unit: Period["unit"] }, sign = 1): Date {
  const n = p.amount * sign;
  const months = { day: 0, month: n, year: n * MONTHS_IN_YEAR }[p.unit];
  const out = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, d.getUTCDate()));
  return p.unit === "day" ? new Date(out.getTime() + n * DAY) : out;
}

// ---------------------------------------------------------------------------
// Reading a contract
// ---------------------------------------------------------------------------

const has = (s: string, ...words: string[]) => words.some((w) => s.toLowerCase().includes(w));
const sentences = (text: string) =>
  text
    .split("\n")
    .flatMap((p) => p.split(". "))
    .map((s) => s.trim())
    .filter(Boolean);

/** Demo: dates, renewal, notice, payment and obligations found by plain rules. */
export function demoTerms(text: string, parties: string[] = []): ExtractedTerm[] {
  const all = sentences(text);
  const startSentence = all.find((s) => has(s, "effective", "dated", "commence", "made on", "as of") && findDates(s).length);
  const start = startSentence ? findDates(startSentence)[0] : null;
  const termSentence = all.find((s) => has(s, "lasts for", "term of", "shall continue for", "remain in effect for", "for a period of") && findPeriod(s));
  const term = termSentence ? findPeriod(termSentence) : null;
  const end = start && term ? addPeriod(start, term) : null;
  const renewSentence = all.find((s) => has(s, "renew") && !has(s, "does not renew", "will not renew", "not renew automatically"));
  const noticeSentence = renewSentence && has(renewSentence, "notice") ? renewSentence : all.find((s) => has(s, "notice of non-renewal", "notice not to renew"));
  const noticePeriod = noticeSentence ? periodNear(noticeSentence, "notice") : null;
  const noticeDue = end && noticePeriod ? addPeriod(end, noticePeriod, -1) : null;
  const termination = all.find((s) => has(s, "terminate") && has(s, "notice") && findPeriod(s));
  const pay = all.find((s) => has(s, " pay", "payable", "invoice") && findPeriod(s));
  const partyOf = (s: string) => parties.find((p) => s.startsWith(p) || s.includes(`${p} shall`) || s.includes(`${p} will`) || s.includes(`${p} must`)) ?? "";
  const obligations = all
    .filter((s) => parties.length && partyOf(s) && has(s, " shall ", " will ", " must ") && s !== pay)
    .slice(0, MAX_OBLIGATIONS);
  const terms: (ExtractedTerm | null)[] = [
    start && startSentence ? { kind: "start", label: "Start date", value: iso(start), date: iso(start), party: "", quote: startSentence } : null,
    term && termSentence ? { kind: "end", label: "End date", value: end ? iso(end) : term.text, date: end ? iso(end) : "", party: "", quote: termSentence } : null,
    renewSentence ? { kind: "renewal", label: "Automatic renewal", value: renewSentence, date: "", party: "", quote: renewSentence } : null,
    noticeSentence && noticePeriod
      ? { kind: "notice", label: "Notice to stop auto-renewal", value: `${noticePeriod.text} before the end date`, date: noticeDue ? iso(noticeDue) : "", party: "", quote: noticeSentence }
      : null,
    termination ? { kind: "notice", label: "Notice to terminate", value: findPeriod(termination)?.text ?? "", date: "", party: partyOf(termination), quote: termination } : null,
    pay ? { kind: "payment", label: "Payment terms", value: findPeriod(pay)?.text ?? "", date: "", party: partyOf(pay), quote: pay } : null,
    ...obligations.map((s) => ({ kind: "obligation" as const, label: "Obligation", value: s, date: "", party: partyOf(s), quote: s })),
  ];
  return terms.filter((t): t is ExtractedTerm => !!t);
}

// A party's short name. Matches ("Acme"); rejects (Acme).
// https://regex101.com/?regex=%5C(%5Cs*%5B%22%E2%80%9C%5D(%5BA-Z%5D%5B%5Cw%26%27-%5D*)%5B%22%E2%80%9D%5D%5Cs*%5C)&flags=g&testString=(%22Acme%22)%20(Acme)
const SHORT_NAME_RE = /\(\s*["“]([A-Z][\w&'-]*)["”]\s*\)/g;
const partiesIn = (text: string) => Array.from(new Set(Array.from(text.matchAll(SHORT_NAME_RE)).map((m) => m[1])));

const TermsSchema = z.object({
  terms: z.array(
    z.object({
      kind: z.enum(TERM_KINDS),
      label: z.string().describe('Short label, like "End date" or "Notice to stop auto-renewal".'),
      value: z.string().describe("The value in a few words."),
      date: z.string().describe("The calendar date as YYYY-MM-DD when one follows from the contract (work it out, e.g. end date minus the notice period), or empty."),
      party: z.string().describe("The party who must act, or empty."),
      quote: z.string().describe("The exact sentence the value comes from, copied from the contract."),
    }),
  ),
});

async function claudeTerms(filename: string, text: string): Promise<ExtractedTerm[]> {
  try {
    await guardUsage();
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: "medium", format: betaZodOutputFormat(TermsSchema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: await withFirm(
        "You read signed contracts and list their key dates and obligations: the start date, end date, renewal terms, notice periods " +
          "(including the last day to give notice to stop an automatic renewal), payment dates, and what each side must do. " +
          "Give each value with the exact sentence it comes from. Work out calendar dates where the contract allows it.",
      ),
      messages: [{ role: "user", content: `<contract name="${escapeAttr(filename)}">\n${asData(text.slice(0, MAX_DOC_CHARS))}\n</contract>` }],
    });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    if (!res.parsed_output) throw new AiError("The AI did not return valid contract terms.");
    return res.parsed_output.terms;
  } catch (err) {
    friendly(err);
  }
}

/** The one calendar date in the text as YYYY-MM-DD. Empty when there is none, more than one, or it isn't a real day. */
export function dayOf(text: string): string {
  const found = findDates(text);
  return found.length === 1 ? iso(found[0]) : "";
}

export async function extractTerms(filename: string, text: string): Promise<ExtractedTerm[]> {
  const found = aiMode() === "demo" ? demoTerms(text, partiesIn(text)) : await claudeTerms(filename, text);
  return found.slice(0, MAX_TERMS).map((t) => ({
    ...t,
    label: t.label.slice(0, LABEL_MAX),
    value: t.value.slice(0, VALUE_MAX),
    quote: t.quote.slice(0, QUOTE_MAX),
    date: dayOf(t.date),
  }));
}

/** Read one contract and save its terms. Values a person fixed are kept, and the same label is not added again. */
export async function readContract(orgId: string, documentId: string): Promise<number> {
  const doc = await withOrg(orgId, async (db) => {
    const r = await db.query<{ filename: string }>("SELECT filename FROM documents WHERE id = $1 AND status = 'ready'", [documentId]);
    if (!r.rows[0]) return null;
    const pages = await db.query<{ text: string }>("SELECT text FROM document_pages WHERE document_id = $1 ORDER BY page_no", [documentId]);
    return { filename: r.rows[0].filename, text: pages.rows.map((p) => p.text).join("\n") };
  });
  if (!doc) return 0;
  const terms = await inOrg(orgId, () => extractTerms(doc.filename, doc.text));
  return withOrg(orgId, async (db) => {
    const kept = await db.query<{ kind: string; label: string }>("SELECT kind, label FROM contract_terms WHERE document_id = $1 AND edited_by IS NOT NULL", [documentId]);
    const fixed = new Set(kept.rows.map((k) => `${k.kind}:${k.label.toLowerCase()}`));
    const fresh = terms.filter((t) => !fixed.has(`${t.kind}:${t.label.toLowerCase()}`));
    const added = await db.query<NewTerm>(
      `INSERT INTO contract_terms (org_id, document_id, kind, label, value, due_on, party, quote)
       SELECT $1, $2, t.kind, t.label, t.value, NULLIF(t.due_on, '')::date, t.party, t.quote
         FROM unnest($3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[]) AS t(kind, label, value, due_on, party, quote)
       RETURNING id, kind, label, to_char(due_on, 'YYYY-MM-DD') AS due_on`,
      [orgId, documentId, fresh.map((t) => t.kind), fresh.map((t) => t.label), fresh.map((t) => t.value), fresh.map((t) => t.date), fresh.map((t) => t.party), fresh.map((t) => t.quote)],
    );
    const before = await db.query<NewTerm>(
      `SELECT t.id, t.kind, t.label, to_char(t.due_on, 'YYYY-MM-DD') AS due_on FROM contract_terms t
        WHERE t.document_id = $1 AND t.edited_by IS NULL AND NOT (t.id = ANY($2::uuid[]))`,
      [documentId, added.rows.map((t) => t.id)],
    );
    await keepAlerts(db, before.rows, added.rows);
    await db.query("DELETE FROM contract_terms WHERE id = ANY($1::uuid[])", [before.rows.map((t) => t.id)]);
    return fresh.length;
  });
}

type NewTerm = { id: string; kind: string; label: string; due_on: string | null };

/**
 * Move the alerts sent, done marks and snoozes to the same dates in the new read. The same date has the same kind,
 * day and label. The AI can word a label differently, so the kind and day are enough when only one date has them.
 */
async function keepAlerts(db: Db, before: NewTerm[], after: NewTerm[]): Promise<void> {
  const sameDay = (a: NewTerm, b: NewTerm) => a.due_on !== null && a.due_on === b.due_on && a.kind === b.kind;
  const sameLabel = (a: NewTerm, b: NewTerm) => sameDay(a, b) && a.label.toLowerCase() === b.label.toLowerCase();
  const taken = new Set<string>();
  const pairs = before.flatMap((old) => {
    const exact = after.find((t) => sameLabel(old, t) && !taken.has(t.id));
    const close = after.filter((t) => sameDay(old, t));
    const only = close.length === 1 && before.filter((t) => sameDay(old, t)).length === 1 ? close[0] : undefined;
    const to = exact ?? only;
    if (to) taken.add(to.id);
    return to ? [{ from: old.id, to: to.id }] : [];
  });
  await db.query("UPDATE date_alerts a SET term_id = p.new_id FROM unnest($1::uuid[], $2::uuid[]) AS p(old_id, new_id) WHERE a.term_id = p.old_id", [
    pairs.map((p) => p.from),
    pairs.map((p) => p.to),
  ]);
}

// ---------------------------------------------------------------------------
// Vaults that hold signed contracts
// ---------------------------------------------------------------------------

/** Mark a Vault as signed contracts and read every file in it, or stop tracking. */
export async function trackVault(db: Db, orgId: string, vaultId: string, on: boolean): Promise<number> {
  await db.query("UPDATE vaults SET tracks_contracts = $2 WHERE id = $1", [vaultId, on]);
  if (!on) return 0;
  const docs = await db.query<{ id: string }>("SELECT id FROM documents WHERE vault_id = $1 AND status = 'ready'", [vaultId]);
  await Promise.all(docs.rows.map((d) => enqueue("contract-terms", orgId, { documentId: d.id }, { uniqueKey: `terms:${d.id}` })));
  return docs.rows.length;
}

/** After a file is read: if its Vault holds signed contracts, read its terms. */
export async function readIfTracked(db: Db, orgId: string, documentId: string): Promise<void> {
  const r = await db.query<{ on: boolean }>("SELECT v.tracks_contracts AS on FROM documents d JOIN vaults v ON v.id = d.vault_id WHERE d.id = $1", [documentId]);
  if (r.rows[0]?.on) await enqueue("contract-terms", orgId, { documentId }, { uniqueKey: `terms:${documentId}` });
}

const TERM_SQL = `SELECT t.id, t.document_id, d.filename, d.vault_id, t.kind, t.label, t.value, to_char(t.due_on, 'YYYY-MM-DD') AS due_on, t.party, t.quote, t.edited_by
  FROM contract_terms t JOIN documents d ON d.id = t.document_id`;

export async function vaultTerms(db: Db, vaultId: string): Promise<ContractTerm[]> {
  const r = await db.query<ContractTerm>(`${TERM_SQL} WHERE d.vault_id = $1 ORDER BY lower(d.filename), array_position($2::text[], t.kind), t.due_on NULLS LAST`, [vaultId, [...TERM_KINDS]]);
  return r.rows;
}

/** A person fixes a value. It stays fixed when the contract is read again. */
export async function fixTerm(db: Db, userId: string, id: string, body: Record<string, unknown>): Promise<ContractTerm> {
  const value = typeof body.value === "string" ? body.value.trim().slice(0, VALUE_MAX) : null;
  const due = typeof body.due_on === "string" ? body.due_on.trim() : null;
  if (due && (due.length !== ISO_DATE || !findDates(due).length)) throw new HttpError(BAD_REQUEST, "Write the date as YYYY-MM-DD.");
  const r = await db.query<{ id: string }>(
    `UPDATE contract_terms SET value = COALESCE($2, value), due_on = CASE WHEN $3::text IS NULL THEN due_on ELSE NULLIF($3, '')::date END,
            edited_by = $4, updated_at = now() WHERE id = $1 RETURNING id`,
    [id, value, due, userId],
  );
  if (!r.rows[0]) throw notFound("Value");
  return (await db.query<ContractTerm>(`${TERM_SQL} WHERE t.id = $1`, [id])).rows[0];
}

export type Upcoming = ContractTerm & { vault: string; matter_id: string | null; matter: string | null; alert_id: string | null; done: boolean; snoozed_until: string | null };

/** Dates coming up in contracts the person can see, soonest first. */
export async function upcomingDates(db: Db, userId: string, opts: { matterId?: string; days: number; from?: string }): Promise<Upcoming[]> {
  const r = await db.query<Upcoming>(
    `SELECT t.id, t.document_id, d.filename, d.vault_id, t.kind, t.label, t.value, to_char(t.due_on, 'YYYY-MM-DD') AS due_on, t.party, t.quote, t.edited_by,
            v.name AS vault, v.matter_id, m.name AS matter,
            a.id AS alert_id, (a.done_at IS NOT NULL) AS done, to_char(a.snoozed_until, 'YYYY-MM-DD') AS snoozed_until
       FROM contract_terms t
       JOIN documents d ON d.id = t.document_id
       JOIN vaults v ON v.id = d.vault_id
       LEFT JOIN matters m ON m.id = v.matter_id
       LEFT JOIN LATERAL (SELECT id, done_at, snoozed_until FROM date_alerts x WHERE x.term_id = t.id AND x.due_on = t.due_on ORDER BY x.sent_at DESC LIMIT 1) a ON true
      WHERE t.due_on IS NOT NULL
        AND t.due_on >= COALESCE($3::date, current_date)
        AND t.due_on <= COALESCE($3::date, current_date) + $2::int
        AND ($4::uuid IS NULL OR v.matter_id = $4::uuid)
        AND ${visibleVaultSql("v", "$1")}
      ORDER BY t.due_on, lower(d.filename)`,
    [userId, opts.days, opts.from ?? null, opts.matterId ?? null],
  );
  return r.rows;
}
