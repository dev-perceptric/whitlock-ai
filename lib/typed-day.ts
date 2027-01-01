import { isoDate, MONTHS } from "./fact-text";

// Dates people type or pick in a form. Days are "2024-03-04" strings, read as UTC so that a time
// zone never moves them. No server code here, so the browser can use it too.

const SEPARATORS = ["/", "-", ".", ","];
const PARTS = 3;
const SHORT_YEAR = 2;
const FULL_YEAR = 4;
const CENTURY = 100;
/** "31" typed in 2026 means 2031, and "85" means 1985. */
const YEARS_AHEAD = 10;
const MONTH_LETTERS = 3;
const WEEK = 7;
const MONTHS_IN_YEAR = 12;
const ISO_LEN = 10;
const DAY_MS = 86_400_000;

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, ISO_LEN);

/** 1 to 12 for a month name or its short form, or 0. */
const monthNamed = (word: string) => (word.length < MONTH_LETTERS ? 0 : MONTHS.findIndex((m) => m.startsWith(word)) + 1);

function fullYear(text: string, thisYear: number): number {
  if (text.length === FULL_YEAR) return Number(text);
  if (text.length !== SHORT_YEAR) return NaN;
  const year = Math.floor(thisYear / CENTURY) * CENTURY + Number(text);
  return year > thisYear + YEARS_AHEAD ? year - CENTURY : year;
}

/** A typed date as YYYY-MM-DD, or null. Takes 2024-03-04, 3/4/2024, March 4, 2024 and 4 March 2024. */
export function readDay(typed: string, thisYear = new Date().getUTCFullYear()): string | null {
  const parts = SEPARATORS.reduce((text, c) => text.replaceAll(c, " "), typed.toLowerCase()).split(" ").filter(Boolean);
  if (parts.length !== PARTS) return null;
  const [a, b, c] = parts;
  const found = (year: number, month: number, day: number) => ([year, month, day].every(Number.isInteger) && isoDate(year, month, day)) || null;
  if (a.length === FULL_YEAR && !monthNamed(a)) return found(Number(a), Number(b), Number(c));
  const year = fullYear(c, thisYear);
  if (monthNamed(b)) return found(year, monthNamed(b), Number(a));
  return found(year, monthNamed(a) || Number(a), Number(b));
}

/** Today where the person is, as YYYY-MM-DD. */
export function today(now = new Date()): string {
  return isoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** Whole days from today to a date. Negative once it has passed. */
export const daysLeft = (date: string, from: string): number => Math.round((Date.parse(date) - Date.parse(from)) / DAY_MS);

/** The person's own date as their browser sent it. Anything more than a day from the UTC date can't be today anywhere, so that falls back to UTC. */
export function sentToday(sent: string | null, now = new Date()): string {
  const here = iso(now);
  const day = sent ? readDay(sent) : null;
  return day && Math.abs(daysLeft(day, here)) <= 1 ? day : here;
}

/** A link to a file that is dated today where the person is. */
export function datedLink(href: string, day = today()): string {
  return `${href}${href.includes("?") ? "&" : "?"}today=${day}`;
}

/** "Mar 4, 2024", or "" for no date. */
export function showDay(day: string): string {
  return day ? utc(day).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "";
}

/** The days on one calendar page, in whole weeks from Sunday. */
export function monthGrid(year: number, month: number): { day: string; inMonth: boolean }[] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const lead = first.getUTCDay();
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((lead + length) / WEEK) * WEEK }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1, i - lead + 1));
    return { day: iso(d), inMonth: d.getUTCMonth() === month - 1 };
  });
}

/** Move by days, or by months while staying inside a shorter month. */
export function moveDay(day: string, by: { days?: number; months?: number }): string {
  const d = utc(day);
  if (by.days) d.setUTCDate(d.getUTCDate() + by.days);
  if (by.months) {
    const months = d.getUTCFullYear() * MONTHS_IN_YEAR + d.getUTCMonth() + by.months;
    const last = new Date(Date.UTC(0, 0, 0));
    last.setUTCFullYear(Math.floor(months / MONTHS_IN_YEAR), (months % MONTHS_IN_YEAR) + 1, 0);
    return iso(new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(d.getUTCDate(), last.getUTCDate()))));
  }
  return iso(d);
}
