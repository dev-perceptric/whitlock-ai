import { readDay } from "./typed-day";

// Checks what the AI read against the words it came from. An amount or a date that the words
// contradict, or that is nowhere in the file, is marked for a person to check.

const CENTS = 100;
const ISO_LEN = 10;

// An amount of money: with a dollar sign, or with cents. Matches "$1,250", "$85.00" and "1,250.00"; rejects "99213".
// https://regex101.com/?flavor=javascript&regex=%5C%24%5Cs%3F%5Cd%5B%5Cd%2C%5D%2A%28%3F%3A%5C.%5Cd%7B1%2C2%7D%29%3F%7C%28%3F%3C%21%5B%5Cd.%2C%5D%29%5Cd%5B%5Cd%2C%5D%2A%5C.%5Cd%7B2%7D%28%3F%21%5B%5Cd.%5D%5Cd%29&flags=g&testString=Visit%2099213%20%241%2C250%20or%201%2C250.00
const MONEY_RE = /\$\s?\d[\d,]*(?:\.\d{1,2})?|(?<![\d.,])\d[\d,]*\.\d{2}(?![\d.]\d)/g;
// Any number. Matches "1,250" and "1250.00".
// https://regex101.com/?flavor=javascript&regex=%5Cd%5B%5Cd%2C%5D%2A%28%3F%3A%5C.%5Cd%2B%29%3F&flags=g&testString=1%2C250%20and%201250.00
const NUMBER_RE = /\d[\d,]*(?:\.\d+)?/g;
// A date in numbers. Matches "03/14/2026", "3-14-26" and "2026-03-14"; rejects "3/14".
// https://regex101.com/?flavor=javascript&regex=%28%3F%3C%21%5B%5Cd%2F-%5D%29%5Cd%7B1%2C4%7D%28%5B%5C%2F.-%5D%29%5Cd%7B1%2C2%7D%5C1%5Cd%7B2%2C4%7D%28%3F%21%5Cd%29&flags=g&testString=03%2F14%2F2026%203-14-26%202026-03-14%203%2F14
const NUMERIC_DATE_RE = /(?<![\d/-])\d{1,4}([/.-])\d{1,2}\1\d{2,4}(?!\d)/g;
// A date in words. Matches "March 14, 2026", "Mar. 14th 2026" and "14 March 2026"; rejects "March 2026".
// https://regex101.com/?flavor=javascript&regex=%5Cb%28%3F%3A%5Ba-z%5D%7B3%2C9%7D%5C.%3F%5Cs%2B%5Cd%7B1%2C2%7D%28%3F%3Ast%7Cnd%7Crd%7Cth%29%3F%7C%5Cd%7B1%2C2%7D%28%3F%3Ast%7Cnd%7Crd%7Cth%29%3F%5Cs%2B%5Ba-z%5D%7B3%2C9%7D%29%5C.%3F%2C%3F%5Cs%2B%5Cd%7B4%7D%5Cb&flags=gi&testString=March%2014%2C%202026%20and%2014%20March%202026
const WRITTEN_DATE_RE = /\b(?:[a-z]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?|\d{1,2}(?:st|nd|rd|th)?\s+[a-z]{3,9})\.?,?\s+\d{4}\b/gi;
// The ending of a day, as in "14th". https://regex101.com/?flavor=javascript&regex=%28%5Cd%29%28%3F%3Ast%7Cnd%7Crd%7Cth%29%5Cb&flags=i&testString=14th
const ORDINAL_RE = /(\d)(?:st|nd|rd|th)\b/i;
// A month and day with no year, as in "3/14". Rejects "3/14/2026".
// https://regex101.com/?flavor=javascript&regex=%28%3F%3C%21%5B%5Cd%2F.-%5D%29%28%5Cd%7B1%2C2%7D%29%5C%2F%28%5Cd%7B1%2C2%7D%29%28%3F%21%5B%5Cd%2F%5D%29&flags=g&testString=3%2F14%20not%203%2F14%2F2026
const SHORT_DATE_RE = /(?<![\d/.-])(\d{1,2})\/(\d{1,2})(?![\d/])/g;

const inCents = (text: string) => Math.round(Number(["$", ",", " "].reduce((t, c) => t.replaceAll(c, ""), text)) * CENTS);
const numbers = (text: string, pattern: RegExp) => Array.from(text.matchAll(pattern), (m) => inCents(m[0]));

/** Whether an amount is what its quote says. A quote that names no amount is checked against the whole file. */
export function amountMatches(amount: number, quote: string, pages: string[]): boolean {
  const want = Math.round(amount * CENTS);
  const quoted = numbers(quote, MONEY_RE);
  if (quoted.length) return quoted.includes(want);
  return [quote, ...pages].some((text) => numbers(text, NUMBER_RE).includes(want));
}

const fullDates = (text: string) =>
  [NUMERIC_DATE_RE, WRITTEN_DATE_RE].flatMap((pattern) => Array.from(text.matchAll(pattern), (m) => readDay(m[0].replace(ORDINAL_RE, "$1")) ?? "")).filter(Boolean);

/** Whether the text has this day without its year. */
const hasShortDate = (iso: string, text: string) =>
  Array.from(text.matchAll(SHORT_DATE_RE)).some((m) => `${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` === iso.slice("YYYY-".length, ISO_LEN));

/** Whether a date is what its quote says. A quote that gives no full date is checked against the whole file. */
export function dateMatches(iso: string, quote: string, pages: string[]): boolean {
  if (hasShortDate(iso, quote)) return true;
  const quoted = fullDates(quote);
  if (quoted.length) return quoted.includes(iso);
  return pages.some((text) => fullDates(text).includes(iso) || hasShortDate(iso, text));
}
