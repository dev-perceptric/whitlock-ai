// Small text rules shared by the facts reader and the injury pages: dates, sentences and
// company names. No server code here, so the browser can use it too.

const MONTH_PAD = 2;
const MIN_YEAR = 1900;
const MAX_YEAR = 2100;
const LAST_DAY = 31;
const MONTHS_IN_YEAR = 12;

export const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

// A date written out or in ISO form. Matches "March 4, 2024" and "2024-03-04"; rejects "March 2024".
// https://regex101.com/?flavor=javascript&regex=%5Cb%28January%7CFebruary%7CMarch%7CApril%7CMay%7CJune%7CJuly%7CAugust%7CSeptember%7COctober%7CNovember%7CDecember%29%5Cs%2B%28%5Cd%7B1%2C2%7D%29%2C%5Cs%2B%28%5Cd%7B4%7D%29%5Cb%7C%5Cb%28%5Cd%7B4%7D%29-%28%5Cd%7B2%7D%29-%28%5Cd%7B2%7D%29%5Cb&flags=g&testString=March%204%2C%202024%20and%202024-03-04%20but%20not%20March%202024
const DATE_RE = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+(\d{4})\b|\b(\d{4})-(\d{2})-(\d{2})\b/g;

// The end of a sentence: a stop, then space. Matches ". " in "late. The"; rejects "late.The".
// https://regex101.com/?flavor=javascript&regex=%28%3F%3C%3D%5B.%21%3F%5D%29%5Cs%2B&flags=&testString=It%20was%20late.%20The%20plant%20closed.The%20end
const SENTENCE_END_RE = /(?<=[.!?])\s+/;

const ORG_ENDINGS = new Set(["inc", "llc", "l l c", "corp", "corporation", "company", "co", "ltd", "llp", "lp", "l p", "plc", "gmbh", "s a"]);
const ABBREVIATIONS = new Set(["mr", "ms", "mrs", "dr", "inc", "corp", "co", "ltd", "no", "st", "jr", "sr", "vs", "v"]);

const pad = (n: number) => String(n).padStart(MONTH_PAD, "0");

/** A real calendar date as YYYY-MM-DD, or "" when it is not one. */
export function isoDate(year: number, month: number, day: number): string {
  if (year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > MONTHS_IN_YEAR || day < 1 || day > LAST_DAY) return "";
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCMonth() === month - 1 ? `${year}-${pad(month)}-${pad(day)}` : "";
}

export function datesIn(text: string): { iso: string; text: string }[] {
  return [...text.matchAll(DATE_RE)]
    .map((m) => ({
      iso: m[1] ? isoDate(Number(m[3]), MONTHS.indexOf(m[1].toLowerCase()) + 1, Number(m[2])) : isoDate(Number(m[4]), Number(m[5]), Number(m[6])),
      text: m[0],
    }))
    .filter((d) => d.iso);
}

/** Split text into sentences, without splitting at "J." or "Inc.". */
export function sentences(text: string): string[] {
  return text
    .split("\n")
    .flatMap((line) =>
      line.split(SENTENCE_END_RE).reduce<string[]>((acc, piece) => {
        const prev = acc[acc.length - 1];
        const lastWord = (prev ?? "").split(" ").pop()?.replace(".", "").toLowerCase() ?? "";
        const joins = prev !== undefined && prev.endsWith(".") && (ABBREVIATIONS.has(lastWord) || lastWord.length === 1);
        return joins ? [...acc.slice(0, -1), `${prev} ${piece}`] : [...acc, piece];
      }, []),
    )
    .map((s) => s.trim())
    .filter(Boolean);
}

export const clean = (s: string) =>
  s
    .toLowerCase()
    .split("")
    .map((ch) => (ch >= "a" && ch <= "z" ? ch : " "))
    .join("")
    .split(" ")
    .filter(Boolean);

/** A company name to compare by: "Mercy Hospital, Inc." and "The Mercy Hospital" are the same. */
export function orgKey(name: string): string {
  const words = clean(name).filter((w) => w !== "the");
  const joined = words.join(" ");
  const ending = [...ORG_ENDINGS].sort((a, b) => b.length - a.length).find((e) => joined === e || joined.endsWith(` ${e}`));
  return ending ? joined.slice(0, joined.length - ending.length).trim() : joined;
}
