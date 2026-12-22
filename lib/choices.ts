// The rules behind Whitlock's own dropdowns. No server code here, so the browser can use it too.

export type Choice<T extends string = string> = { value: T; label: string; hint?: string; disabled?: boolean };

/** Choices whose label or hint holds every typed word, in any case. Labels that start with the typed text come first. */
export function matching<T extends string>(choices: Choice<T>[], typed: string): Choice<T>[] {
  const words = typed.toLowerCase().split(" ").filter(Boolean);
  const found = choices.filter((c) => {
    const text = `${c.label} ${c.hint ?? ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const start = words.join(" ");
  const starts = (c: Choice<T>) => c.label.toLowerCase().startsWith(start);
  return [...found.filter(starts), ...found.filter((c) => !starts(c))];
}

/** The next choice that can be picked in this direction, or the same one at the end of the list. */
export function nextChoice(choices: Choice[], from: number, step: 1 | -1): number {
  for (let i = from + step; i >= 0 && i < choices.length; i += step) if (!choices[i].disabled) return i;
  return from;
}
