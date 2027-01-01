// Find a quote in page text, ignoring differences in spaces and case.
// Returns [start, end] of the match, or null.
function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type QuoteHit = { page: number; at: [number, number]; whole: boolean };

/** Find a quote in a file's pages. The cited page comes first, then the others: for the whole quote, then for its first words. */
export function findInPages(pages: string[], quote: string, cited: number | null): QuoteHit | null {
  if (!quote.trim()) return null;
  const first = cited && cited <= pages.length ? cited : 1;
  const order = [first, ...pages.map((_, i) => i + 1).filter((n) => n !== first)];
  const look = (find: typeof findQuote) => order.reduce<Omit<QuoteHit, "whole"> | null>((hit, page) => {
    const at = hit ? null : find(pages[page - 1] ?? "", quote);
    return at ? { page, at } : hit;
  }, null);
  const whole = look(findAllWords);
  if (whole) return { ...whole, whole: true };
  const start = look(findQuote);
  return start && { ...start, whole: false };
}

const wordsOf = (quote: string) => quote.trim().split(/\s+/).filter(Boolean);

function match(text: string, words: string[]): [number, number] | null {
  const m = words.length ? new RegExp(words.map(escapeRegex).join("\\s+"), "i").exec(text) : null;
  return m && [m.index, m.index + m[0].length];
}

const findAllWords = (text: string, quote: string) => match(text, wordsOf(quote));

export function findQuote(text: string, quote: string): [number, number] | null {
  const words = wordsOf(quote).slice(0, 80);
  // Fall back to the first dozen words, for quotes that run past a page break.
  return match(text, words) ?? (words.length > 12 ? match(text, words.slice(0, 12)) : null);
}
