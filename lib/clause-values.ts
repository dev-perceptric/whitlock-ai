import "server-only";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { groundRules, aiMode, asData, checkStop, claude, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { guardUsage, trackUsage } from "./usage";

// Reads the market terms of a contract as values that can be counted and compared:
// the cap on liability, governing law, payment days, notice to terminate for convenience,
// automatic renewal and the initial term.

export const CLAUSES = ["liability_cap", "governing_law", "payment_days", "convenience_days", "auto_renewal", "initial_term_months"] as const;
export type Clause = (typeof CLAUSES)[number];

/** How values of each clause are compared: numbers on a scale, or named choices. */
export const CLAUSE_INFO: Record<Clause, { label: string; numeric: boolean; unit: string; noun: string }> = {
  liability_cap: { label: "Cap on liability", numeric: true, unit: "x fees", noun: "cap on liability" },
  governing_law: { label: "Governing law", numeric: false, unit: "", noun: "governing law" },
  payment_days: { label: "Payment terms", numeric: true, unit: "days", noun: "payment term" },
  convenience_days: { label: "Notice to end for convenience", numeric: true, unit: "days", noun: "notice to end for convenience" },
  auto_renewal: { label: "Automatic renewal", numeric: false, unit: "", noun: "renewal" },
  initial_term_months: { label: "Initial term", numeric: true, unit: "months", noun: "initial term" },
};

/** One clause value. `num` is set for values on a scale (1 for "1x fees", 30 for "30 days"); `text` is what people read. */
export type ClauseValue = { clause: Clause; num: number | null; text: string; quote: string };

const QUOTE_MAX = 600;
const MAX_TOKENS = 4000;
const MAX_CHARS = 120_000;
const MONTHS_IN_YEAR = 12;
const DECIMALS = 100;

/** Numbers written as words, as their digits. */
const WORD_NUMBERS: Record<string, string> = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  twelve: "12", fifteen: "15", twenty: "20", thirty: "30", "forty-five": "45", sixty: "60", ninety: "90",
  once: "1", twice: "2",
};

const US_STATES = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois",
  "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri",
  "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma",
  "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington",
  "West Virginia", "Wisconsin", "Wyoming", "England and Wales", "England", "Ontario",
];

// The end of a sentence: a period, ! or ? followed by space, unless it ends a short abbreviation.
// Matches the ". " in "fees. The"; rejects the ". " in "U.S. law" and "Inc. shall".
// https://regex101.com/?regex=(%3F%3C!%5Cb(%3F%3A%5BA-Z%5D%7CInc%7CLtd%7CCo%7CNo%7CSec%7Ci%5C.e%7Ce%5C.g))%5B.!%3F%5D%5Cs%2B&testString=fees.%20The%20U.S.%20law
const SENTENCE_END_RE = /(?<!\b(?:[A-Z]|Inc|Ltd|Co|No|Sec|i\.e|e\.g))[.!?]\s+/;
// Runs of white space. Matches "  \n "; rejects "a".
// https://regex101.com/?regex=%5Cs%2B&testString=a%20%20%0A%20b
const SPACES_RE = /\s+/g;
// A number written as digits, words or both: "30", "thirty", "thirty (30)", "forty-five (45)".
// Matches "thirty (30)" and "45"; rejects "thirtieth".
// https://regex101.com/?regex=%5Cb(%5Cd%7B1%2C3%7D%7Cone%7Ctwo%7Cthree%7Cfour%7Cfive%7Csix%7Cseven%7Ceight%7Cnine%7Cten%7Ctwelve%7Cfifteen%7Ctwenty%7Cthirty%7Cforty-five%7Csixty%7Cninety)%5Cb(%3F%3A%5Cs*%5C((%5Cd%7B1%2C3%7D)%5C))%3F&testString=thirty%20(30)%20days
const NUMBER = String.raw`\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|forty-five|sixty|ninety)\b(?:\s*\((\d{1,3})\))?`;
// A count of days. Matches "thirty (30) days" and "45 calendar days"; rejects "30 months".
// https://regex101.com/?regex=%5Cb(thirty)%5Cb(%3F%3A%5Cs*%5C((%5Cd%2B)%5C))%3F%5Cs%2B(%3F%3Acalendar%20%7Cbusiness%20)%3Fdays%3F%5Cb&testString=thirty%20(30)%20days
const DAYS_RE = new RegExp(`${NUMBER}\\s+(?:calendar |business )?days?\\b`, "i");
// A term in months or years. Matches "three (3) years" and "24 months"; rejects "30 days".
// https://regex101.com/?regex=%5Cb(three)%5Cb(%3F%3A%5Cs*%5C((%5Cd%2B)%5C))%3F%5Cs%2B(year%7Cmonth)s%3F%5Cb&testString=three%20(3)%20years
const TERM_RE = new RegExp(`${NUMBER}\\s+(year|month)s?\\b`, "i");
// A multiple of fees in a liability cap. Matches "two (2) times the fees" and "2x the amounts"; rejects "two years".
// https://regex101.com/?regex=%5Cb(two)%5Cb(%3F%3A%5Cs*%5C((%5Cd%2B)%5C))%3F%5Cs*(%3F%3Atimes%7Cx%7Cmultiplied%20by)%5Cb&testString=two%20(2)%20times%20the%20fees
const TIMES_RE = new RegExp(`${NUMBER}\\s*(?:times|x|multiplied by)\\b`, "i");
// "twice" or "two times" spelled with no digits. Matches "twice the fees"; rejects "twin".
// https://regex101.com/?regex=%5Cb(twice%7Conce)%5Cb&testString=twice%20the%20fees
const TWICE_RE = /\b(twice|once)\b/i;
// A dollar amount. Matches "$1,000,000" and "$500,000.00"; rejects "1,000".
// https://regex101.com/?regex=%5C%24%5Cs%3F%5Cd%7B1%2C3%7D(%3F%3A%2C%5Cd%7B3%7D)%2B(%3F%3A%5C.%5Cd%7B2%7D)%3F&testString=%241%2C000%2C000
const DOLLARS_RE = /\$\s?\d{1,3}(?:,\d{3})+(?:\.\d{2})?/;
// A cap sentence: limits liability. Matches "shall not exceed" and "is limited to"; rejects "shall exceed".
// https://regex101.com/?regex=not%20exceed%7Climited%20to%7Cin%20no%20event%7Caggregate%20liability%7Ctotal%20liability&testString=shall%20not%20exceed
const CAP_RE = /not exceed|limited to|in no event|aggregate liability|total liability|cumulative liability/i;
// Fees paid or payable in a period before the claim. Matches "fees paid or payable"; rejects "late fees".
// https://regex101.com/?regex=(fees%7Camounts%7Ccharges)%20(%3F%3Aactually%20)%3F(paid%7Cpayable)&testString=fees%20paid%20or%20payable
const FEES_RE = /(fees|amounts|charges|sums)\s+(?:actually\s+)?(paid|payable)/i;
// No cap at all. Matches "unlimited liability"; rejects "limited liability".
// https://regex101.com/?regex=unlimited%20liability%7Cwithout%20limit&testString=unlimited%20liability
const UNCAPPED_RE = /unlimited liability|without limit(?:ation)? as to amount/i;
// A governing law sentence. Matches "governed by the laws of"; rejects "governed by this Agreement".
// https://regex101.com/?regex=govern(%3F%3Aed%7Cs)%5B%5Cs%5CS%5D%7B0%2C40%7Dlaws%3F%20of&testString=shall%20be%20governed%20by%20and%20construed%20in%20accordance%20with%20the%20laws%20of
const LAW_RE = /govern(?:ed|s|ing)[\s\S]{0,60}laws? of/i;
// Paying invoices. Matches "invoice" and "payment"; rejects "pay grade".
// https://regex101.com/?regex=invoice%7Cpayment%7Cpayable%7Cshall%20pay&testString=payable%20within%20thirty%20days
const PAY_RE = /invoice|payment|payable|shall pay/i;
// Ending the contract for convenience. Matches "for convenience" and "for any reason or no reason"; rejects "convenient".
// https://regex101.com/?regex=for%20(%3F%3Aits%20)%3Fconvenience%7Cfor%20any%20reason%20or%20no%20reason%7Cwithout%20cause&testString=terminate%20for%20convenience
const CONVENIENCE_RE = /for (?:its )?convenience|for any reason or no reason|without cause/i;
// Automatic renewal. Matches "automatically renew" and "shall renew automatically"; rejects "renewal fee".
// https://regex101.com/?regex=automatic(%3F%3Aally)%3F%5Cs%2B(%3F%3Abe%5Cs%2B)%3Frenew%7Crenew(%3F%3Aed%7Cs)%3F%5Cs%2Bautomatically%7Cevergreen&testString=shall%20automatically%20renew
const RENEW_RE = /automatic(?:ally)?\s+(?:be\s+)?renew|renew(?:ed|s)?\s+automatically|evergreen|successive\s+(?:one|1|twelve)[\s\S]{0,20}renewal/i;
// An initial term. Matches "initial term"; rejects "terms".
// https://regex101.com/?regex=initial%20term%7Cterm%20of%20this%20agreement&testString=The%20initial%20term%20of%20this%20Agreement
const INITIAL_RE = /initial term|term of this agreement shall be|shall continue for a period of/i;
// Liability, in any form. Matches "liability" and "liable"; rejects "reliance".
// https://regex101.com/?regex=liab&testString=aggregate%20liability
const LIABILITY_RE = /liab/i;
// When a payment is due. Matches "within" and "net"; rejects "with".
// https://regex101.com/?regex=%5Cb(within%7Cafter%7Cfollowing%7Cnet)%5Cb&testString=payable%20within%2030%20days
const DUE_RE = /\b(within|after|following|net)\b/i;
// Ending the contract. Matches "terminate" and "termination"; rejects "determine".
// https://regex101.com/?regex=%5Cbterminat&testString=may%20terminate%20this%20Agreement
const TERMINATE_RE = /\bterminat/i;

const clean = (s: string) => s.replace(SPACES_RE, " ").trim();

function sentences(text: string): string[] {
  return clean(text).split(SENTENCE_END_RE).map((s) => s.trim()).filter(Boolean);
}

/** A number from digits or words: "thirty (30)" reads as 30. */
function numberOf(m: RegExpMatchArray | null): number | null {
  if (!m) return null;
  if (m[2]) return Number(m[2]);
  const n = Number(m[1]);
  if (Number.isFinite(n)) return n;
  const word = WORD_NUMBERS[m[1].toLowerCase()];
  return word ? Number(word) : null;
}

const round = (n: number) => Math.round(n * DECIMALS) / DECIMALS;
const quoteOf = (s: string) => s.slice(0, QUOTE_MAX);

function liabilityCap(all: string[]): ClauseValue | null {
  const s = all.find((x) => LIABILITY_RE.test(x) && (CAP_RE.test(x) || UNCAPPED_RE.test(x)));
  if (!s) return null;
  if (UNCAPPED_RE.test(s)) return { clause: "liability_cap", num: null, text: "Uncapped", quote: quoteOf(s) };
  if (FEES_RE.test(s)) {
    const times = numberOf(s.match(TIMES_RE)) ?? numberOf(s.match(TWICE_RE));
    const multiple = times ?? 1;
    return { clause: "liability_cap", num: multiple, text: `${multiple}x fees`, quote: quoteOf(s) };
  }
  const dollars = s.match(DOLLARS_RE);
  if (dollars) return { clause: "liability_cap", num: null, text: `Fixed amount (${dollars[0].replace(" ", "")})`, quote: quoteOf(s) };
  return null;
}

function governingLaw(all: string[]): ClauseValue | null {
  const s = all.find((x) => LAW_RE.test(x));
  if (!s) return null;
  const tail = s.slice(s.search(LAW_RE));
  const state = [...US_STATES].sort((a, b) => b.length - a.length).find((name) => tail.includes(name));
  return state ? { clause: "governing_law", num: null, text: state, quote: quoteOf(s) } : null;
}

function paymentDays(all: string[]): ClauseValue | null {
  const s = all.find((x) => PAY_RE.test(x) && DUE_RE.test(x) && DAYS_RE.test(x));
  const days = numberOf(s?.match(DAYS_RE) ?? null);
  return s && days ? { clause: "payment_days", num: days, text: `${days} days`, quote: quoteOf(s) } : null;
}

function convenienceDays(all: string[]): ClauseValue | null {
  const s = all.find((x) => TERMINATE_RE.test(x) && CONVENIENCE_RE.test(x) && DAYS_RE.test(x));
  const days = numberOf(s?.match(DAYS_RE) ?? null);
  return s && days ? { clause: "convenience_days", num: days, text: `${days} days`, quote: quoteOf(s) } : null;
}

function autoRenewal(all: string[]): ClauseValue | null {
  const yes = all.find((x) => RENEW_RE.test(x));
  if (yes) return { clause: "auto_renewal", num: null, text: "Renews automatically", quote: quoteOf(yes) };
  const term = all.find((x) => INITIAL_RE.test(x));
  return term ? { clause: "auto_renewal", num: null, text: "No automatic renewal", quote: quoteOf(term) } : null;
}

function initialTerm(all: string[]): ClauseValue | null {
  const s = all.find((x) => INITIAL_RE.test(x) && TERM_RE.test(x));
  const m = s?.match(TERM_RE) ?? null;
  const n = numberOf(m);
  if (!s || !m || !n) return null;
  const months = m[3].toLowerCase() === "year" ? n * MONTHS_IN_YEAR : n;
  return { clause: "initial_term_months", num: months, text: `${months} months`, quote: quoteOf(s) };
}

/** Read the clause values with keyword rules. Used without an AI key, and to check AI answers. */
export function demoValues(text: string): ClauseValue[] {
  const all = sentences(text);
  return [liabilityCap(all), governingLaw(all), paymentDays(all), convenienceDays(all), autoRenewal(all), initialTerm(all)].filter((v): v is ClauseValue => v !== null);
}

const ValueSchema = z.object({
  values: z.array(
    z.object({
      clause: z.enum(CLAUSES),
      number: z.number().nullable().describe("liability_cap: the multiple of fees (1 for fees paid in the last 12 months), null for a fixed amount or no cap. Days for payment_days and convenience_days. Months for initial_term_months. Null for the others."),
      text: z.string().describe('Short value: "1x fees", "Fixed amount ($1,000,000)", "Uncapped", "Delaware", "30 days", "Renews automatically", "No automatic renewal", "36 months".'),
      quote: z.string().describe("The exact sentence from the contract, copied word for word."),
    }),
  ),
});

async function claudeValues(text: string): Promise<ClauseValue[]> {
  try {
    await guardUsage();
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(ValueSchema) },
      system:
        groundRules() + " You read commercial contracts and pull out market terms. Only report a clause the contract states. Quote the sentence exactly. Leave a clause out when the contract does not cover it.",
      messages: [{ role: "user", content: `Clauses: ${CLAUSES.join(", ")}.\n\n<contract>\n${asData(text.slice(0, MAX_CHARS))}\n</contract>` }],
    });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    const flat = clean(text);
    return (res.parsed_output?.values ?? [])
      .filter((v) => v.quote && flat.includes(clean(v.quote)))
      .map((v) => ({ clause: v.clause, num: v.number === null ? null : round(v.number), text: v.text.slice(0, QUOTE_MAX), quote: quoteOf(clean(v.quote)) }));
  } catch (err) {
    friendly(err);
  }
}

/** The clause values in a contract, one per clause at most. */
export async function readValues(text: string): Promise<ClauseValue[]> {
  const found = aiMode() === "demo" ? demoValues(text) : await claudeValues(text);
  const seen = new Set<Clause>();
  return found.filter((v) => (seen.has(v.clause) ? false : (seen.add(v.clause), true)));
}
