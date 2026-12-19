// Keyword matching for demo mode (no API key), shared by playbook checks and review table cells.

const MIN_WORD = 3;
const STEM = 5;

/** Lowercase word stems longer than 3 letters, without repeats. */
export function stems(s: string): string[] {
  const list = s
    .toLowerCase()
    .split(" ")
    .map((w) => Array.from(w).filter((ch) => ch >= "a" && ch <= "z").join(""))
    .filter((w) => w.length > MIN_WORD);
  return Array.from(new Set(list.map((w) => w.slice(0, STEM))));
}

/** The paragraph that shares the most words with the text, or null. */
export function bestParagraph(paragraphs: string[], text: string): string | null {
  const keys = stems(text);
  const scored = paragraphs.map((p) => ({ p, score: keys.filter((k) => p.toLowerCase().includes(k)).length }));
  const best = scored.reduce((a, b) => (b.score > a.score ? b : a), { p: "", score: 0 });
  return best.score ? best.p.trim() : null;
}

/** Demo rule check: the clause is found by its name, and fails when every key word of the "never" text is in it. */
export function demoRule(paragraphs: string[], clause: string, never: string): { status: "meets" | "fails" | "missing"; paragraph: string } {
  const paragraph = bestParagraph(paragraphs, clause);
  if (!paragraph) return { status: "missing", paragraph: "" };
  const words = stems(never);
  const fails = words.length > 0 && words.every((w) => paragraph.toLowerCase().includes(w));
  return { status: fails ? "fails" : "meets", paragraph };
}
