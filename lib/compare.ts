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
