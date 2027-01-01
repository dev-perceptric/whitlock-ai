// @mentions in a comment: finding the name being typed, and who the finished text names.

export type Named = { id: string; name: string };

const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/** The name being typed after an @, up to the cursor, or null. An @ inside a word, as in an email address, is not a mention. */
export function typedMention(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const start = before.lastIndexOf("@");
  if (start < 0 || isWordChar(before[start - 1])) return null;
  const query = before.slice(start + 1);
  return query.includes("\n") ? null : { start, query };
}

/** People whose name, or a later part of it, starts with what was typed. */
export function matchPeople<T extends Named>(people: T[], query: string): T[] {
  const q = query.toLowerCase();
  return people.filter((p) => p.name.toLowerCase().startsWith(q) || p.name.toLowerCase().split(" ").some((w) => q !== "" && w.startsWith(q)));
}

/**
 * Ids of the people the text mentions with @ and their full name. Someone taken out of the text
 * is not included. When two people share a name, `picked` says which one was meant.
 */
export function mentionedIn(text: string, people: Named[], picked: string[]): string[] {
  const low = text.toLowerCase();
  const byLength = [...people].sort((a, b) => b.name.length - a.name.length);
  const names = new Set<string>();
  for (let at = low.indexOf("@"); at >= 0; at = low.indexOf("@", at + 1)) {
    if (isWordChar(low[at - 1])) continue;
    const found = byLength.find((p) => p.name && low.startsWith(p.name.toLowerCase(), at + 1) && !isWordChar(low[at + 1 + p.name.length]));
    if (found) names.add(found.name.toLowerCase());
  }
  return [...names].flatMap((name) => {
    const same = people.filter((p) => p.name.toLowerCase() === name).map((p) => p.id);
    const chosen = same.filter((id) => picked.includes(id));
    return chosen.length ? chosen : same;
  });
}
