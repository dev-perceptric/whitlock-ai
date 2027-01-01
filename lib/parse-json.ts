// The escape JSON uses for the NUL character. Matches "\u0000" in the raw body; rejects "\u0001".
// https://regex101.com/?regex=%5C%5Cu0000&testString=%5Cu0000
const NUL_ESCAPE = /\\u0000/;

/** JSON from a request, without NUL characters. A paste can carry them unseen, and Postgres cannot store them. */
export function parseJson(text: string): unknown {
  if (!NUL_ESCAPE.test(text)) return JSON.parse(text);
  return JSON.parse(text, (_key, v: unknown) => (typeof v === "string" ? v.replaceAll("\u0000", "") : v));
}
