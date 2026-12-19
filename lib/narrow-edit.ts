// Make a suggested edit as small as it can be, so a tracked change touches only the words that change.
// "within thirty (30) days" -> "within ten (10) days" becomes "thirty (30)" -> "ten (10)".

export type Narrowed = { find: string; replace: string };

const sameCount = (a: string[], b: string[]) => {
  const limit = Math.min(a.length, b.length);
  const first = Array.from({ length: limit }, (_, i) => i).find((i) => a[i] !== b[i]);
  return first ?? limit;
};

/** The changed words only. The whole edit is kept when nothing would be left to find (a pure insertion). */
export function narrowEdit(find: string, replace: string): Narrowed {
  const a = find.split(" ");
  const b = replace.split(" ");
  const head = sameCount(a, b);
  const tail = Math.min(sameCount([...a].reverse(), [...b].reverse()), a.length - head, b.length - head);
  const inner = a.slice(head, a.length - tail).join(" ");
  if (!inner.trim()) return { find, replace };
  return { find: inner, replace: b.slice(head, b.length - tail).join(" ") };
}
