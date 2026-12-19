// Find a quote in page text, ignoring differences in spaces and case.
// Returns [start, end] of the match, or null.
function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function findQuote(text: string, quote: string): [number, number] | null {
  const words = quote.trim().split(/\s+/).filter(Boolean).slice(0, 80);
  if (!words.length) return null;
  const m = new RegExp(words.map(escapeRegex).join("\\s+"), "i").exec(text);
  if (m) return [m.index, m.index + m[0].length];
  // Fall back to the first dozen words, for quotes that run past a page break.
  if (words.length > 12) {
    const m2 = new RegExp(words.slice(0, 12).map(escapeRegex).join("\\s+"), "i").exec(text);
    if (m2) return [m2.index, m2.index + m2[0].length];
  }
  return null;
}
