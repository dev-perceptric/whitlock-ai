// A chronology shows each fact beside its date and its amount. Records often start a line with the
// same date and end it with the same charge, so the text drops them when they say the same thing.

type Fact = { description: string; happened_on: string | null; amount: string | null };

const CENTURY = 100;
const THIS_CENTURY = 2000;
// A date at the start of a line, and the space or dash after it. Matches "03/14/2026 Ground transport" and
// "3-14-26: visit"; rejects "Seen on 03/14/2026" and "2026-03-14 visit".
// https://regex101.com/?regex=%5E%5Cs*%28%5Cd%7B1%2C2%7D%29%5B%2F-%5D%28%5Cd%7B1%2C2%7D%29%5B%2F-%5D%28%5Cd%7B4%7D%7C%5Cd%7B2%7D%29%28%3F%21%5Cd%29%5B%5Cs%3A%2C-%5D%2B&flags=g&testString=03%2F14%2F2026%20Ground%20transport
const LEADING_DATE = /^\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})(?!\d)[\s:,-]+/;

// A dollar amount at the end of a line. Matches " $2,450.00" and " $980"; rejects "$980.00 due" and "980.00".
// https://regex101.com/?regex=%5Cs%5C%24%28%5Cd%5B%5Cd%2C%5D*%28%3F%3A%5C.%5Cd%7B2%7D%29%3F%29%5Cs*%24&flags=g&testString=Ground%20transport%20%24980.00
const LAST_AMOUNT = /\s\$(\d[\d,]*(?:\.\d{2})?)\s*$/;

function dayOf([, month, day, year]: RegExpMatchArray): string {
  const full = Number(year) < CENTURY ? THIS_CENTURY + Number(year) : Number(year);
  return `${full}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/** What the record says, without a date or an amount the screen already shows beside it. */
export function shortText(f: Fact): string {
  const date = f.description.match(LEADING_DATE);
  const dated = date && dayOf(date) === f.happened_on ? f.description.slice(date[0].length) : f.description;
  const money = dated.match(LAST_AMOUNT);
  const repeated = money && f.amount && Number(money[1].replaceAll(",", "")) === Number(f.amount);
  const short = (repeated ? dated.slice(0, -money[0].length) : dated).trim();
  // "03/14/2026 $980.00" is all date and amount, so it stays whole.
  return short && !short.startsWith("$") ? short : f.description;
}

// Everything but letters and digits. Matches the "." and " " in "visit. "; rejects "visit2".
// https://regex101.com/?regex=%5B%5E%5Cp%7BL%7D%5Cp%7BN%7D%5D%2B&flags=gu&testString=First%20visit.
const NOT_WORDS = /[^\p{L}\p{N}]+/gu;
const words = (s: string) => s.toLowerCase().replace(NOT_WORDS, " ").trim();

/** Two texts with the same words, so showing both would repeat one. */
export const sameWords = (a: string, b: string): boolean => words(a) === words(b);

/** The text is only that date, however it's written, so showing the date as well would repeat it. */
export function saysDate(text: string, iso: string): boolean {
  const day = new Date(`${iso}T00:00:00Z`);
  const write = (locale: string, month: "long" | "short" | "numeric") => day.toLocaleDateString(locale, { year: "numeric", month, day: "numeric", timeZone: "UTC" });
  return [iso, write("en-US", "long"), write("en-US", "short"), write("en-US", "numeric"), write("en-GB", "long"), write("en-GB", "short")].some((d) => sameWords(d, text));
}
