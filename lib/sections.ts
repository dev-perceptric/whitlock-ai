// Works out which section of a contract a passage is in, from the numbers at the start of its lines.
// Pure text, so the server, the browser and older saved files all agree.

const MAX_HEADING_CHARS = 90;
const MAX_RUN_IN_CHARS = 60;
const MIN_CAPS = 4;
const SMALL_WORD = 3;
const LETTERS = 26;

// A named part at the start of a line. In "ARTICLE III. TERM" it captures "ARTICLE", "III" and ". TERM"; rejects "Particle 3".
// https://regex101.com/?regex=%5E(article%7Csection%7Cexhibit%7Cschedule%7Cannex%7Cappendix)%5Cs%2B(%5Cd%2B(%3F%3A%5C.%5Cd%2B)*%7C%5BA-Z%5D%7B1%2C6%7D(%3F%3A-%5Cd%2B)%3F)(%3F!%5B%5Cw-%5D)(.*)%24&flags=i&testString=ARTICLE%20III.%20TERM
const NAMED = /^(article|section|exhibit|schedule|annex|appendix)\s+(\d+(?:\.\d+)*|[A-Z]{1,6}(?:-\d+)?)(?![\w-])(.*)$/is;
// A number such as "3.", "3.2" or "B-4" before a word. Captures the number; rejects "3.5 percent" and "30 days".
// https://regex101.com/?regex=%5E(%5Cd%7B1%2C3%7D(%3F%3A%5C.%5Cd%7B1%2C3%7D)%2B%7C%5Cd%7B1%2C3%7D(%3F%3D%5C.)%7C%5BA-Z%5D-%5Cd%2B(%3F%3A%5C.%5Cd%2B)*)%5C.%3F%5Cs%2B(%3F%3D%5B%5Cp%7BLu%7D%22%E2%80%9C(%5B%5D)&flags=u&testString=3.2%20Renewal
const NUMBER = /^(\d{1,3}(?:\.\d{1,3})+|\d{1,3}(?=\.)|[A-Z]-\d+(?:\.\d+)*)\.?\s+(?=[\p{Lu}"“([])/u;
// A letter or number in brackets, as in "(a) the". Captures "a"; rejects "(the Seller)".
// https://regex101.com/?regex=%5E%5C((%5Ba-z%5D%7B1%2C5%7D%7C%5BA-Z%5D%7B1%2C2%7D%7C%5Cd%7B1%2C3%7D)%5C)(%3F%3D%5Cs%7C%24)&testString=(a)%20the
const BRACKET = /^\(([a-z]{1,5}|[A-Z]{1,2}|\d{1,3})\)(?=\s|$)/;
// A number Word writes by itself. In "3.2." it captures "3.2"; rejects "(a)".
// https://regex101.com/?regex=%5E(%5Cd%2B(%3F%3A%5C.%5Cd%2B)*%7C%5BA-Z%5D-%5Cd%2B)%5B.)%3A%5D%3F%24&testString=3.2.
const OWN_NUMBER = /^(\d+(?:\.\d+)*|[A-Z]-\d+)[.):]?$/;
// A lone letter or roman number Word writes by itself. In "(iv)" or "b." it captures the letters; rejects "3.2".
// https://regex101.com/?regex=%5E%5C(%3F(%5BA-Za-z%5D%7B1%2C5%7D%7C%5Cd%2B)%5B.)%5D%3F%24&testString=(iv)
const OWN_SUB = /^\(?([A-Za-z]{1,5}|\d+)[.)]?$/;
// A short title before the first sentence. In "Renewal Term. This Agreement renews" it captures "Renewal Term".
// https://regex101.com/?regex=%5E(%5B%5Cp%7BLu%7D%5D%5B%5E.%3B%3A%5D%7B1%2C60%7D)%5B.%3A%5D(%3F%3A%5Cs%7C%24)&flags=u&testString=Renewal%20Term.%20This
const RUN_IN = new RegExp(`^(\\p{Lu}[^.;:]{1,${MAX_RUN_IN_CHARS}})[.:](?:\\s|$)`, "u");
const ROMAN = /^(?=[ivxlc])(c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$/i;
const ENDS_LIKE_TEXT = /[;,.]$/;
const STARTS_TITLE = /^\s*($|[.:–—-])/;

const ROMAN_VALUE: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100 };
const romanOf = (s: string): number => {
  if (!ROMAN.test(s)) return 0;
  const n = Array.from(s.toLowerCase(), (c) => ROMAN_VALUE[c]);
  return n.reduce((sum, v, i) => sum + (v < (n[i + 1] ?? 0) ? -v : v), 0);
};
/** "a" is 1 and "z" is 26. After that Word doubles the letter, so "aa" is 27. */
const letterOf = (s: string): number => (new Set(s.toLowerCase()).size === 1 && /^[a-z]+$/i.test(s) ? (s.length - 1) * LETTERS + s.toLowerCase().charCodeAt(0) - "a".charCodeAt(0) + 1 : 0);
const caseOf = (s: string) => (/\d/.test(s) ? "n" : s === s.toLowerCase() ? "a" : "A");
const isNext = (a: string, b: string): boolean => {
  if (caseOf(a) !== caseOf(b)) return false;
  if (caseOf(a) === "n") return Number(b) === Number(a) + 1;
  return (letterOf(a) > 0 && letterOf(b) === letterOf(a) + 1) || (romanOf(a) > 0 && romanOf(b) === romanOf(a) + 1);
};
const isFirst = (s: string) => ["1", "a", "i"].includes(s.toLowerCase());

const capital = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1).toLowerCase();

type Named = { kind: string; id: string; rest: string };
/** "Exhibit B" or "ARTICLE III. TERM" as a heading, but not "Section 3.2 requires notice." */
function named(line: string): Named | null {
  const m = NAMED.exec(line.trim());
  if (!m) return null;
  const [, kind, id, rest] = m;
  const title = STARTS_TITLE.test(rest) || (line.length <= MAX_HEADING_CHARS && !ENDS_LIKE_TEXT.test(line.trim()) && isTitle(rest));
  return title ? { kind: capital(kind), id, rest } : null;
}

/** Every longer word starts with a capital. */
export function isTitle(text: string): boolean {
  const words = text.trim().split(/\s+/).filter((w) => /\p{L}/u.test(w));
  return words.length > 0 && words.every((w) => w.replace(/[^\p{L}]/gu, "").length <= SMALL_WORD || /^[^\p{L}]*\p{Lu}/u.test(w));
}

const isCaps = (text: string) => text === text.toUpperCase() && (text.match(/\p{Lu}/gu)?.length ?? 0) >= MIN_CAPS;

/** Follows the numbers from the top of a file, and knows the section at each line. */
export class Sections {
  private top = "";
  private main = "";
  private subs: string[] = [];

  /** Read the next line. `label` is a number Word writes by itself. Returns the section the line is in, such as "3.2(a)". */
  next(text: string, label = ""): string {
    if (label) this.own(label.trim());
    else this.typed(text.trim());
    return this.now();
  }

  now(): string {
    return [this.top, this.main + this.subs.map((s) => `(${s})`).join("")].filter(Boolean).join(", ");
  }

  private set(main: string): void {
    this.main = main;
    this.subs = [];
  }

  private name({ kind, id }: Named): void {
    if (kind === "Section") return this.set(id);
    if (kind === "Article") return this.set(`Article ${id}`);
    this.top = `${kind} ${id}`;
    this.set("");
  }

  private own(label: string): void {
    const n = named(label);
    const number = OWN_NUMBER.exec(label)?.[1];
    const sub = OWN_SUB.exec(label)?.[1];
    if (n) this.name(n);
    else if (number && !label.startsWith("(")) this.set(number);
    else if (sub) this.sub(sub);
  }

  private typed(line: string): void {
    const n = named(line);
    const number = NUMBER.exec(line)?.[1];
    const sub = BRACKET.exec(line)?.[1];
    if (n) this.name(n);
    else if (number) this.set(number);
    else if (sub) this.sub(sub);
  }

  private sub(s: string): void {
    const at = this.subs.findLastIndex((x) => isNext(x, s));
    if (at >= 0) this.subs = [...this.subs.slice(0, at), s];
    else if (isFirst(s)) this.subs = [...this.subs, s];
    else {
      const same = this.subs.findLastIndex((x) => caseOf(x) === caseOf(s));
      this.subs = same >= 0 ? [...this.subs.slice(0, same), s] : [...this.subs, s];
    }
  }
}

export type Heading = { title: string; level: number; whole: boolean };

/** Whether a line is a heading, or a clause that opens with its title. `whole` means the line is nothing but the heading. */
export function headingOf(text: string, { label = "", bold = false, level = 0 }: { label?: string; bold?: boolean; level?: number } = {}): Heading | null {
  const line = text.trim();
  if (!line) return null;
  if (level) return { title: line.slice(0, MAX_HEADING_CHARS), level, whole: true };
  const named_ = named(line);
  const short = line.length <= MAX_HEADING_CHARS;
  if (named_ && short) return { title: line, level: named_.kind === "Section" ? 2 : 1, whole: true };
  const typed = NUMBER.exec(line);
  const number = label ? OWN_NUMBER.exec(label.trim())?.[1] : typed?.[1];
  const words = label || !typed ? line : line.slice(typed[0].length);
  const depth = number ? Math.min(3, number.split(".").length) : 0;
  if (short && !ENDS_LIKE_TEXT.test(words) && (isCaps(words) || ((bold || depth > 0) && isTitle(words)) || (label && named(label)))) return { title: words, level: depth || 1, whole: true };
  const runIn = depth ? RUN_IN.exec(words)?.[1] : undefined;
  return runIn && isTitle(runIn) ? { title: runIn, level: depth, whole: words.length <= runIn.length + 1 } : null;
}

/** The section a place in a file's saved text is in, or "" when nothing there is numbered. */
export function sectionAt(pages: string[], page: number, offset: number): string {
  const read = new Sections();
  const before = [...pages.slice(0, page - 1), (pages[page - 1] ?? "").slice(0, offset)].join("\n").split("\n");
  // The line the place is in counts too, whole, so a quote from the middle of 3.2 is in 3.2.
  const rest = (pages[page - 1] ?? "").slice(offset).split("\n")[0];
  before[before.length - 1] += rest;
  before.forEach((line) => read.next(line));
  return read.now();
}

// A bare number such as "3.2(a)" or "B-4". Rejects "Article III" and "Exhibit B, 4".
// https://regex101.com/?regex=%5E(%3F%3A%5Cd%7C%5BA-Z%5D-%5Cd%7C%5C()&testString=3.2(a)
const BARE = /^(?:\d|[A-Z]-\d|\()/;

/** "Section 3.2(a)", "Article III" or "Exhibit B, 4". */
export const sectionName = (section: string): string => (BARE.test(section) ? `Section ${section}` : section);

/** Where a citation points, in words: the section of a Word file, or the page of any other. "" when a Word file has no numbers there. */
export function placeName(s: { filename: string; page?: number | null; section?: string }): string {
  if (s.section) return sectionName(s.section);
  return s.page && !s.filename.toLowerCase().endsWith(".docx") ? `page ${s.page}` : "";
}
