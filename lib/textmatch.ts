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
  const chars = Array.from(s, (c, i) => ({ c: FOLD[c] ?? c, i }));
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
