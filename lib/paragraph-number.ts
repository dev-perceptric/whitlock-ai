// The number Word writes in front of a paragraph by itself, when a document is sent to the AI and back.

// A clause number at the start. In "3.2 The Seller" and "(a) the" it matches "3.2 " and "(a) "; rejects "The Seller".
// https://regex101.com/?regex=%5E%5Cs*(%3F%3A(%3F%3Aarticle%7Csection)%5Cs%2B%5B%5CdIVXLC.%5D%2B%7C%5C(%5BA-Za-z0-9%5D%7B1%2C5%7D%5C)%7C%5Cd%2B(%3F%3A%5C.%5Cd%2B)*%5B.)%5D%3F)%5Cs%2B&flags=i&testString=3.2%20The%20Seller
const NUMBER = /^\s*(?:(?:article|section)\s+[\dIVXLC.]+|\([A-Za-z0-9]{1,5}\)|\d+(?:\.\d+)*[.)]?)\s+/i;

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

/** ` number="3.2"` for the paragraph's tag, or nothing. */
export const numberTag = (label: string | undefined): string => (label ? ` number="${Array.from(label, (c) => ESCAPES[c] ?? c).join("")}"` : "");

/** The same edit without the clause number in front, or null when it has none or changes it. */
export function withoutNumber(e: { find: string; replace: string }): { find: string; replace: string } | null {
  const number = NUMBER.exec(e.find)?.[0];
  if (!number) return null;
  const now = NUMBER.exec(e.replace)?.[0];
  if (now && now.trim() !== number.trim()) return null;
  return { find: e.find.slice(number.length), replace: e.replace.slice(now?.length ?? 0) };
}
