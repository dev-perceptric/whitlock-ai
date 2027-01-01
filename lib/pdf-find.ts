// Finding words in a PDF page. A PDF gives its text in small pieces, so we compare
// letters and digits only, and remember which piece each one came from.

/** Part of one text piece: items[item].slice(start, end). */
export type Range = { item: number; start: number; end: number };

/** Enough of a quote's start to be sure of it, when its end is on another page. */
const START_LETTERS = 30;

// One letter or digit in any alphabet. Matches "a", "é", "7"; rejects "-" and " ".
// https://regex101.com/?regex=%5B%5Cp%7BL%7D%5Cp%7BN%7D%5D&flags=gu&testString=a%20%C3%A9%20-7
const LETTER = /[\p{L}\p{N}]/u;

type Letter = { c: string; item: number; start: number; end: number };

/** The letters of the pieces, each with its place. "ﬁ" counts as "f" and "i", both at the same place. */
function letters(items: string[]): Letter[] {
  return items.flatMap((text, item) => {
    const out: Letter[] = [];
    let at = 0;
    for (const ch of text) {
      const end = at + ch.length;
      for (const c of ch.normalize("NFKC").toLowerCase()) if (LETTER.test(c)) out.push({ c, item, start: at, end });
      at = end;
    }
    return out;
  });
}

const key = (text: string) => letters([text]).map((l) => l.c).join("");

function rangesOf(hit: Letter[]): Range[] {
  return hit.reduce<Range[]>((list, l) => {
    const last = list.at(-1);
    if (last?.item === l.item) return [...list.slice(0, -1), { ...last, end: Math.max(last.end, l.end) }];
    return [...list, { item: l.item, start: l.start, end: l.end }];
  }, []);
}

/** Every place the words appear, as the parts of the pieces to mark. */
export function findAll(items: string[], words: string): Range[][] {
  return search(letters(items), key(words));
}

function search(all: Letter[], needle: string): Range[][] {
  if (!needle) return [];
  // One entry per UTF-16 unit, so indexOf positions map straight back to letters.
  const units = all.flatMap((l) => Array.from({ length: l.c.length }, () => l));
  const text = all.map((l) => l.c).join("");
  const found: Range[][] = [];
  for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + needle.length)) found.push(rangesOf(units.slice(at, at + needle.length)));
  return found;
}

/** The first place the whole quote appears. */
export function findWhole(items: string[], quote: string): Range[] | null {
  return search(letters(items), key(quote))[0] ?? null;
}

/** The first place a quote appears: the whole quote, or its start when the rest is on the next page. Look for the whole quote on every page first. */
export function findQuoteIn(items: string[], quote: string): Range[] | null {
  const all = letters(items);
  const needle = key(quote);
  const whole = search(all, needle)[0];
  if (whole) return whole;
  return needle.length > START_LETTERS ? (search(all, needle.slice(0, START_LETTERS))[0] ?? null) : null;
}
