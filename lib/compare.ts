import { diffArrays } from "diff";

export type DiffPart = { kind: "same" | "added" | "removed"; text: string };

// Splits text into words and the spaces between them, keeping both.
// Accepts: runs of whitespace, as in "a  b" (the "  " is kept as its own piece). Rejects: "$18,500", which stays one word.
// https://regex101.com/?regex=(%5Cs%2B)&flags=&testString=rent%20of%20%2418%2C500%2C%20due
const TOKEN_RE = /(\s+)/;

/** A word-level redline from one text to another. Whole words change, so "$18,500" becomes "$21,000". */
export function compareText(before: string, after: string): DiffPart[] {
  return diffArrays(before.split(TOKEN_RE), after.split(TOKEN_RE)).map((p) => {
    const kind: DiffPart["kind"] = (p.added && "added") || (p.removed && "removed") || "same";
    return { kind, text: p.value.join("") };
  });
}

type Compared = { from: number; to: number; blankA: boolean; blankB: boolean; same: boolean; cut: boolean };

/** What to say above the redline when it can't speak for itself, or "" when it can. A version with no text is often a scan. */
export function compareNote({ from, to, blankA, blankB, same, cut }: Compared): string {
  if (blankA && blankB) return "There's no text to compare. These versions may be scans, so please open the files to check them.";
  if (blankA || blankB) return `There's no text in v${blankA ? from : to}, so there's nothing to compare it with. It may be a scan.`;
  if (!same) return "";
  return cut ? "The parts that were compared have the same text. The rest of these files wasn't checked." : "These versions have the same text.";
}
