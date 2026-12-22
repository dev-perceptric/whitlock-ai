import { BAD_REQUEST, HttpError, str } from "./errors";
import { isoDate } from "./fact-text";

// Checks for dates and dollar amounts that people type into injury forms.

const DATE_MAX = 20;
const MONEY_MAX = 30;
const MAX_DOLLARS = 999_999_999_999;
const CENTS = 100;
const DATE_PARTS = 3;

/** A date typed as 2026-03-14, or null when left empty. */
export function dateField(value: unknown, field: string): string | null {
  const s = str(value ?? "", field, DATE_MAX, false);
  if (!s) return null;
  const parts = s.split("-").map(Number);
  const date = parts.length === DATE_PARTS && parts.every(Number.isInteger) ? isoDate(parts[0], parts[1], parts[2]) : "";
  if (!date) throw new HttpError(BAD_REQUEST, `${field} must be a date like 2026-03-14.`);
  return date;
}

/** Dollars typed as "$100,000" or 100000, as a plain number string, or null when left empty. */
export function moneyField(value: unknown, field: string): string | null {
  const s = typeof value === "number" ? String(value) : str(value ?? "", field, MONEY_MAX, false);
  if (!s) return null;
  const n = Number(["$", ",", " "].reduce((text, c) => text.replaceAll(c, ""), s) || NaN);
  if (!Number.isFinite(n) || n < 0 || n > MAX_DOLLARS) throw new HttpError(BAD_REQUEST, `${field} must be a dollar amount, like 100,000.`);
  return (Math.round(n * CENTS) / CENTS).toFixed(2);
}
