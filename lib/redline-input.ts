import { BAD_REQUEST, HttpError } from "./errors";
import type { Edit } from "./redline";
import { WHY_TEXT, type Why } from "./textmatch";

// The edits a person picked, on their way in, and the ones that could not be made, on their way out.

export const MAX_EDITS = 1000;
const MAX_TEXT = 50_000;
/** Carries the skipped edits next to a downloaded file. */
export const SKIPPED_HEADER = "X-Redline-Skipped";

/** An edit that was not made: its place in the list that was sent, and why. */
export type Skipped = { index: number; why: Why };

export function parseEdits(value: unknown): Edit[] {
  if (!Array.isArray(value) || !value.length) throw new HttpError(BAD_REQUEST, "Pick at least one edit.");
  if (value.length > MAX_EDITS) throw new HttpError(BAD_REQUEST, `That's ${value.length} edits, and one file can take ${MAX_EDITS} at a time. Please leave some out.`);
  return value.map((v, i) => {
    const e = (v ?? {}) as Record<string, unknown>;
    const [find, replace, reason] = [e.find, e.replace, e.reason].map((x) => (typeof x === "string" ? x : ""));
    if (!find) throw new HttpError(BAD_REQUEST, `Edit ${i + 1} doesn't say what text to change. Please leave it out and try again.`);
    if ([find, replace, reason].some((x) => x.length > MAX_TEXT)) throw new HttpError(BAD_REQUEST, `The edit that starts with "${find.slice(0, 60)}" is too long. Please leave it out and try again.`);
    const paragraph = Number.isInteger(e.paragraph) && Number(e.paragraph) >= 0 ? Number(e.paragraph) : undefined;
    return { find, replace, reason, ...(paragraph === undefined ? {} : { paragraph }) };
  });
}

/** The edits that were not made. Throws when none were, because the file would be the same as before. */
export function skippedList(why: (Why | null)[]): Skipped[] {
  const skipped = why.flatMap((w, index) => (w ? [{ index, why: w }] : []));
  if (skipped.length < why.length) return skipped;
  const reasons = Array.from(new Set(skipped.map((s) => `${WHY_TEXT[s.why]}.`)));
  throw new HttpError(BAD_REQUEST, `None of these edits could be made. ${reasons.join(" ")} Please make the change by hand in Word.`);
}
