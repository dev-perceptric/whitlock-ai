// Finding the AI's quoted text in a real document. Word files use curly quotes,
// long dashes, non-breaking spaces and double spaces; the AI often writes plain
// ones. These helpers find the span anyway and return the document's own text,
// so a tracked change can replace exactly what is there.

const FOLD: Record<string, string> = {
  "\u2039": "<",
  "\u2018": "'",
  "\u2019": "'",
  "\u201A": "'",
  "\u2032": "'",
  "\u201C": '"',
  "\u201D": '"',
  "\u201E": '"',
  "\u2033": '"',
  "\u2013": "-",
  "\u2014": "-",
  "\u2011": "-",
  "\u00A0": " ",
  "\u2007": " ",
  "\u202F": " ",
  "\t": " ",
  "\n": " ",
  "\r": " ",
};

type Folded = { text: string; map: number[] };

/** Fold quotes, dashes and spaces, and squeeze runs of spaces. map[i] is the original index of folded char i. */
export function fold(s: string): Folded {
  const chars = s.split("").map((c, i) => ({ c: FOLD[c] ?? c, i }));
  const kept = chars.filter((x, k) => !(x.c === " " && chars[k - 1]?.c === " "));
  return { text: kept.map((x) => x.c).join(""), map: kept.map((x) => x.i) };
}

/**
 * The text in `paragraph` that matches `find`, written as the paragraph writes it,
 * or null. An exact match wins; otherwise quotes, dashes and spaces are ignored.
 */
export function locate(paragraph: string, find: string): string | null {
  if (!find) return null;
  if (paragraph.includes(find)) return find;
  const p = fold(paragraph);
  const f = fold(find).text.trim();
  if (!f) return null;
  const at = p.text.indexOf(f);
  if (at < 0) return null;
  const start = p.map[at];
  const end = p.map[at + f.length - 1] + 1;
  return paragraph.slice(start, end);
}

/** The first paragraph's version of `find`, or null when no paragraph has it. */
export function snapFind(paragraphs: string[], find: string): string | null {
  return paragraphs.reduce<string | null>((hit, p) => hit ?? locate(p, find), null);
}

/** Why an edit could not be made. */
export type Why = "missing" | "repeated" | "overlap" | "protected" | "same";

export const WHY_TEXT: Record<Why, string> = {
  missing: "This text isn't in the file",
  repeated: "This wording is in the file more than once",
  overlap: "This overlaps another edit you picked",
  protected: "This text is in a locked or automatic form field",
  same: "This edit changes nothing",
};

export type Placed = { find: string; paragraph: number; why: Why | null };

const countIn = (text: string, find: string) => (find ? text.split(find).length - 1 : 0);

/** How many times this wording is in the paragraph, the way `locate` matches it. */
const times = (paragraph: string, find: string) => countIn(paragraph, find) || countIn(fold(paragraph).text, fold(find).text.trim());

/**
 * The one place in the file an edit means. `hint` is the paragraph it was written for. Without it, or when the
 * text is not there, the wording has to be in the file exactly once.
 */
export function placeFind(paragraphs: string[], find: string, hint?: number): Placed {
  const there = hint === undefined ? null : locate(paragraphs[hint] ?? "", find);
  if (there && hint !== undefined) return { find: there, paragraph: hint, why: times(paragraphs[hint], find) > 1 ? "repeated" : null };
  const exact = paragraphs.some((p) => !!find && p.includes(find));
  const hits = paragraphs.map((p, i) => ({ i, text: exact && !p.includes(find) ? null : locate(p, find) })).filter((h): h is { i: number; text: string } => h.text !== null);
  if (!hits.length) return { find, paragraph: -1, why: "missing" };
  return { find: hits[0].text, paragraph: hits[0].i, why: hits.length > 1 || times(paragraphs[hits[0].i], find) > 1 ? "repeated" : null };
}
