// Proofread a contract with plain code: defined terms, cross-references, numbers written twice,
// party names, exhibits and section numbering. No AI, so it is fast, free and the same every time.

export const PROOF_KINDS = ["undefined_term", "unused_term", "cross_reference", "number_mismatch", "party_name", "missing_exhibit", "numbering"] as const;
export type ProofKind = (typeof PROOF_KINDS)[number];

export type ProofIssue = {
  kind: ProofKind;
  message: string;
  /** The text the issue is about, copied from the paragraph. */
  quote: string;
  /** Index of the paragraph in the list given. */
  paragraph: number;
  /** A suggested fix: replace `find` (inside the paragraph) with `replace`. */
  edit: { find: string; replace: string } | null;
};

const MAX_ISSUES_PER_KIND = 25;
const MIN_NAME_CHARS = 5;
const MAX_TYPO_DISTANCE = 2;
const HUNDRED = 100;

// A defined term at the end of brackets, or before "means". Matches ("Purchase Price"), (each, a "Party") and "Seller" means; rejects (Seller) and "seller".
// https://regex101.com/?regex=%5C(%5B%5E()%22%E2%80%9C%E2%80%9D%5D*%5B%22%E2%80%9C%5D(%5BA-Z%5D%5B%5Cw%26%27%5C-%20%5D%7B0%2C60%7D%3F)%5B%22%E2%80%9D%5D%5Cs*%5C)%7C%5B%22%E2%80%9C%5D(%5BA-Z%5D%5B%5Cw%26%27%5C-%20%5D%7B0%2C60%7D%3F)%5B%22%E2%80%9D%5D%5Cs%2B(%3F%3Ameans%7Cshall%20mean%7Chas%20the%20meaning)&flags=g&testString=(%22Purchase%20Price%22)%20(each%2C%20a%20%22Party%22)%20%22Seller%22%20means%20(Seller)
const DEFINITION_RE = /\([^()"“”]*["“]([A-Z][\w&'\- ]{0,60}?)["”]\s*\)|["“]([A-Z][\w&'\- ]{0,60}?)["”]\s+(?:means|shall mean|has the meaning)/g;

// A party named in full with its short name. Matches Acme Corp ("Acme"); rejects acme ("Acme") and Acme Corp (Acme).
// https://regex101.com/?regex=((%3F%3A%5BA-Z%5D%5B%5Cw.%26%27-%5D*%5Cs%2B)%7B1%2C5%7D%5BA-Z%5D%5B%5Cw.%26%27-%5D*)%5Cs*%5C(%5Cs*%5B%22%E2%80%9C%5D(%5BA-Z%5D%5B%5Cw%26%27-%5D*)%5B%22%E2%80%9D%5D%5Cs*%5C)&flags=g&testString=Acme%20Corp%20(%22Acme%22)%20and%20Brightline%20LLC%20(%22Brightline%22)
const PARTY_RE = /((?:[A-Z][\w.&'-]*\s+){1,5}[A-Z][\w.&'-]*)\s*\(\s*["“]([A-Z][\w&'-]*)["”]\s*\)/g;

// A capitalized phrase of two or more words after "the". Matches "the Purchase Price"; rejects "the purchase price" and "the Seller".
// https://regex101.com/?regex=%5Cbthe%20((%3F%3A%5BA-Z%5D%5Ba-z%5D%2B)(%3F%3A%20%5BA-Z%5D%5Ba-z%5D%2B)%2B)%5Cb&flags=g&testString=the%20Purchase%20Price%20the%20purchase%20price%20the%20Seller
const CAPITAL_PHRASE_RE = /\bthe ((?:[A-Z][a-z]+)(?: [A-Z][a-z]+)+)\b/g;

// A reference to a section. Matches "Section 9.3" and "Clauses 4"; rejects "section" alone.
// https://regex101.com/?regex=%5Cb(%3F%3ASection%7CClause%7CArticle)s%3F%5Cs%2B(%5Cd%2B(%3F%3A%5C.%5Cd%2B)*)&flags=g&testString=Section%209.3%20Clauses%204%20section
const REFERENCE_RE = /\b(?:Section|Clause|Article)s?\s+(\d+(?:\.\d+)*)/g;

// The number at the start of a numbered paragraph. Matches "9.3." in "9.3. Notices" and "Section 2" in "Section 2 Term"; rejects "Term 2".
// https://regex101.com/?regex=%5E%5Cs*(%3F%3A(%3F%3ASection%7CArticle%7CClause)%5Cs%2B)%3F(%5Cd%2B(%3F%3A%5C.%5Cd%2B)*)%5B.)%5D%3F%5Cs&testString=9.3.%20Notices
const NUMBERED_RE = /^\s*(?:(?:Section|Article|Clause)\s+)?(\d+(?:\.\d+)*)[.)]?\s/;

// A whole number in words, then in digits. Matches "ten (12)" and "three hundred and sixty-five (365)"; rejects "ten days" and "(12)".
// https://regex101.com/?regex=%5Cb((%3F%3Azero%7Cone%7Ctwo%7Cthree%7Cfour%7Cfive%7Csix%7Cseven%7Ceight%7Cnine%7Cten%7Celeven%7Ctwelve%7Cthirteen%7Cfourteen%7Cfifteen%7Csixteen%7Cseventeen%7Ceighteen%7Cnineteen%7Ctwenty%7Cthirty%7Cforty%7Cfifty%7Csixty%7Cseventy%7Ceighty%7Cninety%7Chundred%7Cthousand%7Cmillion)(%3F%3A%5B-%5Cu2010%5Cu2011%5Cs%5D%2B(%3F%3Aand%5Cs%2B)%3F(%3F%3Azero%7Cone%7Ctwo%7Cthree%7Cfour%7Cfive%7Csix%7Cseven%7Ceight%7Cnine%7Cten%7Celeven%7Ctwelve%7Cthirteen%7Cfourteen%7Cfifteen%7Csixteen%7Cseventeen%7Ceighteen%7Cnineteen%7Ctwenty%7Cthirty%7Cforty%7Cfifty%7Csixty%7Cseventy%7Ceighty%7Cninety%7Chundred%7Cthousand%7Cmillion))*)%5Cs*%5C((%5Cd%2B)%5C)&flags=gi&testString=ten%20(12)%20three%20hundred%20and%20sixty-five%20(365)%20ten%20days
const WORDS_THEN_DIGITS_RE =
  /\b((?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)(?:[-\u2010\u2011\s]+(?:and\s+)?(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million))*)\s*\((\d+)\)/gi;

// Number words at the very end. Matches "one hundred and twenty" in "for one hundred and twenty"; rejects "twenty days".
// https://regex101.com/?regex=%5Cb(%3F%3Azero%7Cone%7Ctwo%7Cthree%7Cfour%7Cfive%7Csix%7Cseven%7Ceight%7Cnine%7Cten%7Celeven%7Ctwelve%7Cthirteen%7Cfourteen%7Cfifteen%7Csixteen%7Cseventeen%7Ceighteen%7Cnineteen%7Ctwenty%7Cthirty%7Cforty%7Cfifty%7Csixty%7Cseventy%7Ceighty%7Cninety%7Chundred%7Cthousand%7Cmillion)(%3F%3A%5B-%5Cu2010%5Cu2011%5Cs%5D%2B(%3F%3Aand%5Cs%2B)%3F(%3F%3Azero%7Cone%7Ctwo%7Cthree%7Cfour%7Cfive%7Csix%7Cseven%7Ceight%7Cnine%7Cten%7Celeven%7Ctwelve%7Cthirteen%7Cfourteen%7Cfifteen%7Csixteen%7Cseventeen%7Ceighteen%7Cnineteen%7Ctwenty%7Cthirty%7Cforty%7Cfifty%7Csixty%7Cseventy%7Ceighty%7Cninety%7Chundred%7Cthousand%7Cmillion))*%24&flags=i&testString=for%20one%20hundred%20and%20twenty
const NUMBER_AT_END_RE =
  /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)(?:[-\u2010\u2011\s]+(?:and\s+)?(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million))*$/i;

// What follows a section of a law. Matches " of the Civil Code" and "(a) of the Securities Act"; rejects " of this Agreement".
// https://regex101.com/?regex=%5E(%3F%3A%5B%5Cs%5Cd()%2C.-%5D%7C%5C(%5Ba-zA-Z%5D%2B%5C)%7C%5Cb%5BA-Z%5D%5Cb%7C%5Cb(%3F%3Aand%7Cor%7Cthrough%7Cto)%5Cb)*%5Cb(%3F%3Aof%7Cunder)%5Cs%2B(%3F%3Athe%5Cs%2B)%3F(%3F%3A%5BA-Z%5D%5B%5Cw.%2C%26%27%E2%80%99-%5D*%5Cs%2B(%3F%3A(%3F%3Aof%7Cand%7Cfor%7Con)%5Cs%2B(%3F%3Athe%5Cs%2B)%3F)%3F)%7B0%2C8%7D(%3F%3AAct%7CCode%7CLaws%3F%7CStatutes%3F%7CRegulations%3F%7CRules%3F%7CTreaty%7CConstitution%7COrdinance%7CDirective%7CU%5C.S%5C.C%7CC%5C.F%5C.R)%5Cb&flags=&testString=(a)%20of%20the%20Securities%20Act%20of%201933
const LAW_AFTER_RE =
  /^(?:[\s\d(),.-]|\([a-zA-Z]+\)|\b[A-Z]\b|\b(?:and|or|through|to)\b)*\b(?:of|under)\s+(?:the\s+)?(?:[A-Z][\w.,&'’-]*\s+(?:(?:of|and|for|on)\s+(?:the\s+)?)?){0,8}(?:Act|Code|Laws?|Statutes?|Regulations?|Rules?|Treaty|Constitution|Ordinance|Directive|U\.S\.C|C\.F\.R)\b/;
// What comes before a section of a law. Matches "Internal Revenue Code " and "26 U.S.C. "; rejects "under ".
// https://regex101.com/?regex=%5Cb(%3F%3ACode%7CAct%7CLaw%7CStatutes%3F%7CRegulations%3F%7CIRC%7CU%5C.%3FS%5C.%3FC%5C.%3F%7CC%5C.%3FF%5C.%3FR%5C.%3F%7CReg%5C.)%5B%5Cs%2C%5D%2B(%3F%3A%C2%A7%2B%5Cs*)%3F%24&flags=&testString=under%20Internal%20Revenue%20Code%20
const LAW_BEFORE_RE = /\b(?:Code|Act|Law|Statutes?|Regulations?|IRC|U\.?S\.?C\.?|C\.?F\.?R\.?|Reg\.)[\s,]+(?:§+\s*)?$/;
// A letter right after a section number, as in many laws. Matches the "A" in "409A"; rejects "(a)" and " and".
// https://regex101.com/?regex=%5E%5BA-Za-z%5D&flags=&testString=A%20of%20the%20Code
const LETTER_AFTER_RE = /^[A-Za-z]/;

// A reference to an exhibit or schedule. Matches "Exhibit A" and "Schedule 2"; rejects "exhibit a".
// https://regex101.com/?regex=%5Cb(Exhibit%7CSchedule%7CAnnex%7CAppendix)%5Cs%2B(%5BA-Z0-9%5D%7B1%2C3%7D)%5Cb&flags=g&testString=Exhibit%20A%20Schedule%202%20exhibit%20a
const EXHIBIT_REF_RE = /\b(Exhibit|Schedule|Annex|Appendix)\s+([A-Z0-9]{1,3})\b/g;

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const TEN = 10;
/** "twenty" is the second ten. */
const FIRST_TENS = 2;
const UNITS: Record<string, number> = Object.fromEntries([...ONES.map((w, i) => [w, i]), ...TENS.map((w, i) => [w, (i + FIRST_TENS) * TEN])]);

/** Common capitalized names that are not defined terms. */
const NOT_TERMS = new Set(["United States", "United Kingdom", "New York", "State Of", "Supreme Court", "District Court", "Internal Revenue", "Internal Revenue Code"]);

const SCALES: Record<string, number> = { thousand: 1_000, million: 1_000_000 };
// Between the words of a number. Splits "thirty-one" and "one hundred"; never splits "ten".
// https://regex101.com/?regex=%5B-%5Cu2010%5Cu2011%5Cs%5D%2B&flags=g&testString=thirty-one%20hundred
const BETWEEN_WORDS_RE = /[-\u2010\u2011\s]+/;
// The "and" between two number words. Matches " and " in "five and ten"; rejects "thousand".
// https://regex101.com/?regex=%5Cs%2Band%5Cs%2B&flags=gi&testString=five%20and%20ten
const NUMBER_AND_RE = /\s+and\s+/gi;
const numberParts = (words: string) => words.toLowerCase().split(BETWEEN_WORDS_RE).filter(Boolean);
const isScale = (word: string | undefined) => word === "hundred" || (word ?? "") in SCALES;

/** "three hundred and sixty-five" is 365. Returns null for words that are not one number. */
export function wordsToNumber(words: string): number | null {
  const parts = numberParts(words);
  if (!parts.length || isScale(parts[0])) return null;
  let total = 0;
  let group = 0;
  for (const [i, p] of parts.entries()) {
    const last = group % HUNDRED;
    if (p === "and") {
      if (!isScale(parts[i - 1]) || i === parts.length - 1) return null;
    } else if (p === "hundred") group *= HUNDRED;
    else if (p in SCALES) {
      total += group * SCALES[p];
      group = 0;
    } else if (!(p in UNITS) || (last && (last % TEN || last < FIRST_TENS * TEN || UNITS[p] >= TEN))) return null;
    else group += UNITS[p];
  }
  return total + group;
}

/** Edit distance between two words. */
export function distance(a: string, b: string): number {
  const first = Array.from({ length: b.length + 1 }, (_, j) => j);
  const last = Array.from(a).reduce(
    (prev, ca, i) =>
      Array.from(b).reduce((row, cb, j) => [...row, Math.min(prev[j + 1] + 1, row[j] + 1, prev[j] + (ca === cb ? 0 : 1))], [i + 1]),
    first,
  );
  return last[b.length];
}

// Anything that is not a letter. Matches ", " in "Acme, Inc."; rejects "Acme".
// https://regex101.com/?regex=%5B%5EA-Za-z%5D%2B&flags=g&testString=Acme%2C%20Inc.
const NOT_LETTER_RE = /[^A-Za-z]+/;

const all = (re: RegExp, text: string) => Array.from(text.matchAll(re));
// Characters with a meaning in a regex. Matches "." in "Acme Inc."; rejects "Acme".
// https://regex101.com/?regex=%5B.*%2B%3F%5E%24%7B%7D()%7C%5B%5C%5D%5C%5C%5D&flags=g&testString=Acme%20Inc.
const SPECIAL_RE = /[.*+?^${}()|[\]\\]/g;
const escapeRe = (s: string) => s.replace(SPECIAL_RE, "\\$&");
// Word-bounded, case-sensitive count of a defined term, escaped first.
// Matches "Seller" in "the Seller agrees"; rejects "Sellers" and "seller".
// https://regex101.com/?regex=%5CbSeller%5Cb&flags=g&testString=the%20Seller%20agrees%20Sellers%20seller
const countOf = (term: string, text: string) => all(new RegExp(`\\b${escapeRe(term)}\\b`, "g"), text).length;
// A defined term in quotes. Matches "Seller" with its quotes; rejects Seller without them.
// https://regex101.com/?regex=%5B%22%E2%80%9C%5DSeller%5B%22%E2%80%9D%5D&flags=g&testString=%22Seller%22%20Seller
const quotedCount = (term: string, text: string) => all(new RegExp(`["“]${escapeRe(term)}["”]`, "g"), text).length;

/** `label` is the number Word writes by itself. */
type Para = { text: string; i: number; label?: string };

function definitions(paras: Para[]): { term: string; paragraph: number }[] {
  const found = paras.flatMap((p) => all(DEFINITION_RE, p.text).map((m) => ({ term: (m[1] ?? m[2] ?? "").trim(), paragraph: p.i })));
  return found.filter((d, k) => d.term && found.findIndex((x) => x.term === d.term) === k);
}

function numbering(paras: Para[]): { number: string; paragraph: number; heading: string }[] {
  return paras
    .map((p) => ({ m: NUMBERED_RE.exec(p.label ? `${p.label} ` : p.text), p }))
    .filter((x): x is { m: RegExpExecArray; p: Para } => !!x.m)
    .map(({ m, p }) => ({ number: m[1], paragraph: p.i, heading: (p.label ? p.text : p.text.slice(m[0].length)).split(". ")[0].trim() }));
}

function unusedTerms(defs: { term: string; paragraph: number }[], paras: Para[], text: string): ProofIssue[] {
  return defs
    .filter((d) => countOf(d.term, text) - quotedCount(d.term, text) <= 0)
    .map((d) => ({
      kind: "unused_term" as const,
      message: `"${d.term}" is defined but never used.`,
      quote: d.term,
      paragraph: d.paragraph,
      edit: null,
    }));
}

function undefinedTerms(defs: { term: string }[], headings: string[], parties: string[], paras: Para[]): ProofIssue[] {
  if (!defs.length) return [];
  const known = new Set([...defs.map((d) => d.term), ...headings, ...parties]);
  const seen = new Set<string>();
  return paras.flatMap((p) =>
    all(CAPITAL_PHRASE_RE, p.text)
      .map((m) => m[1])
      .filter((phrase) => !known.has(phrase) && !NOT_TERMS.has(phrase) && !seen.has(phrase))
      .map((phrase) => {
        seen.add(phrase);
        return { kind: "undefined_term" as const, message: `"${phrase}" is capitalized like a defined term but is not defined.`, quote: phrase, paragraph: p.i, edit: null };
      }),
  );
}

/** Whether a reference is to a section of a law, such as "Section 409A of the Code". */
function isLaw(text: string, m: RegExpMatchArray): boolean {
  const at = m.index ?? 0;
  const after = text.slice(at + m[0].length);
  return LETTER_AFTER_RE.test(after) || LAW_AFTER_RE.test(after) || LAW_BEFORE_RE.test(text.slice(0, at));
}

function badReferences(numbers: Set<string>, paras: Para[]): ProofIssue[] {
  if (!numbers.size) return [];
  return paras.flatMap((p) =>
    all(REFERENCE_RE, p.text)
      .filter((m) => !numbers.has(m[1]) && !isLaw(p.text, m))
      .map((m) => ({ kind: "cross_reference" as const, message: `${m[0]} does not exist in this document.`, quote: m[0], paragraph: p.i, edit: null })),
  );
}

/** The last number in a run of number words: "ten" in "five and ten", and all of "one hundred and ten". */
function lastNumber(words: string): string {
  const parts = Array.from(words.matchAll(NUMBER_AND_RE)).filter((m) => !isScale(numberParts(words.slice(0, m.index)).pop()));
  const cut = parts.pop();
  return cut ? words.slice((cut.index ?? 0) + cut[0].length) : words;
}

/** The number written in words at the end of the text: 120 in "a term of one hundred and twenty". */
export function numberAtEnd(text: string): { words: string; value: number } | null {
  const words = lastNumber(NUMBER_AT_END_RE.exec(text)?.[0] ?? "");
  const value = wordsToNumber(words);
  return value === null ? null : { words, value };
}

function numberMismatches(paras: Para[]): ProofIssue[] {
  return paras.flatMap((p) =>
    all(WORDS_THEN_DIGITS_RE, p.text).flatMap((m) => {
      const words = lastNumber(m[1]);
      const value = wordsToNumber(words);
      if (value === null || value === Number(m[2])) return [];
      const quote = m[0].slice(m[1].length - words.length);
      return [
        {
          kind: "number_mismatch" as const,
          message: `"${quote}" says two different numbers. Check which one is meant.`,
          quote,
          paragraph: p.i,
          edit: { find: quote, replace: `${quote.slice(0, quote.lastIndexOf("("))}(${value})` },
        },
      ];
    }),
  );
}

/** An edit that carries its whole sentence, so the fix lands in this place and not at the first match in the file. */
function inSentence(paragraph: string, word: string, fix: string): { find: string; replace: string } {
  const sentence = paragraph.split(". ").find((x) => x.includes(word)) ?? word;
  return { find: sentence, replace: sentence.split(word).join(fix) };
}

function partyNames(paras: Para[], text: string): { issues: ProofIssue[]; names: string[] } {
  const parties = paras.flatMap((p) => all(PARTY_RE, p.text).map((m) => ({ full: m[1].trim(), short: m[2], paragraph: p.i, at: m.index ?? 0, raw: m[0] })));
  const fullUses = parties.flatMap((party) =>
    paras
      .filter((p) => p.i !== party.paragraph && p.text.includes(party.full))
      .map((p) => ({
        kind: "party_name" as const,
        message: `"${party.full}" is called "${party.short}" in this agreement. Use the defined name.`,
        quote: party.full,
        paragraph: p.i,
        edit: inSentence(p.text, party.full, party.short),
      })),
  );
  const shorts = parties.map((x) => x.short).filter((s) => s.length >= MIN_NAME_CHARS);
  // Splits on anything that is not a letter. Splits "Acme, Inc." into "Acme" and "Inc"; never splits "Acme".
  // https://regex101.com/?regex=%5B%5EA-Za-z%5D%2B&flags=g&testString=Acme%2C%20Inc.
  const words = Array.from(new Set(text.split(NOT_LETTER_RE).filter((w) => w.length >= MIN_NAME_CHARS && w[0] === w[0].toUpperCase() && w[0] !== w[0].toLowerCase())));
  const typos = words.flatMap((w) =>
    shorts
      .filter((s) => w !== s && !shorts.includes(w) && distance(w.toLowerCase(), s.toLowerCase()) <= MAX_TYPO_DISTANCE && distance(w.toLowerCase(), s.toLowerCase()) > 0)
      .map((s) => {
        const at = paras.find((p) => countOf(w, p.text) > 0);
        return { kind: "party_name" as const, message: `"${w}" looks like a misspelling of "${s}".`, quote: w, paragraph: at?.i ?? 0, edit: at ? inSentence(at.text, w, s) : null };
      }),
  );
  return { issues: [...fullUses, ...typos], names: parties.flatMap((x) => [x.full, x.short]) };
}

function missingExhibits(paras: Para[]): ProofIssue[] {
  const headingOf = (p: Para) => {
    const first = all(EXHIBIT_REF_RE, p.text.trim())[0];
    return first && first.index === 0 ? `${first[1]} ${first[2]}` : null;
  };
  const attached = new Set(paras.map(headingOf).filter((h): h is string => !!h));
  const seen = new Set<string>();
  return paras.flatMap((p) =>
    all(EXHIBIT_REF_RE, p.text)
      .map((m) => `${m[1]} ${m[2]}`)
      .filter((name) => !attached.has(name) && !seen.has(name))
      .map((name) => {
        seen.add(name);
        return { kind: "missing_exhibit" as const, message: `${name} is referred to but not attached.`, quote: name, paragraph: p.i, edit: null };
      }),
  );
}

/** Section numbers that skip or repeat: 1, 2, 4 or 3.1, 3.1. Each level is checked under its parent. */
function numberingGaps(numbers: { number: string; paragraph: number }[]): ProofIssue[] {
  const parentOf = (n: string) => n.split(".").slice(0, -1).join(".");
  const lastOf = (n: string) => Number(n.split(".").pop());
  return numbers.flatMap((n, k) => {
    const prev = numbers.slice(0, k).reverse().find((x) => parentOf(x.number) === parentOf(n.number) && x.number.split(".").length === n.number.split(".").length);
    if (!prev) return [];
    const want = lastOf(prev.number) + 1;
    const got = lastOf(n.number);
    if (got === want) return [];
    const expected = [parentOf(n.number), String(want)].filter(Boolean).join(".");
    const message = got === lastOf(prev.number) ? `Section ${n.number} is numbered twice.` : `Section numbers skip from ${prev.number} to ${n.number}; ${expected} is missing.`;
    return [{ kind: "numbering" as const, message, quote: n.number, paragraph: n.paragraph, edit: null }];
  });
}

/** Every issue the proofreader finds, in the order of the document. */
export function proofread(paragraphs: string[], labels: string[] = []): ProofIssue[] {
  const paras = paragraphs.map((text, i) => ({ text, i, label: labels[i] })).filter((p) => p.text.trim());
  const text = paras.map((p) => p.text).join("\n");
  const defs = definitions(paras);
  const numbers = numbering(paras);
  const party = partyNames(paras, text);
  const groups = [
    unusedTerms(defs, paras, text),
    undefinedTerms(defs, numbers.map((n) => n.heading), party.names, paras),
    badReferences(new Set(numbers.map((n) => n.number)), paras),
    numberMismatches(paras),
    party.issues,
    missingExhibits(paras),
    numberingGaps(numbers),
  ];
  return groups.flatMap((g) => g.slice(0, MAX_ISSUES_PER_KIND)).sort((a, b) => a.paragraph - b.paragraph);
}
