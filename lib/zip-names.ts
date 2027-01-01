const NAME_MAX = 120;
/** A longer "ending" is part of the name, as in "v1.final draft for the board". */
const ENDING_MAX = 12;

/** Cut a long name, but keep its ending (".pdf"), because it says how to open the file. */
function shorten(name: string): string {
  if (name.length <= NAME_MAX) return name;
  const dot = name.lastIndexOf(".");
  const ending = dot > 0 && name.length - dot <= ENDING_MAX ? name.slice(dot) : "";
  return name.slice(0, NAME_MAX - ending.length).trimEnd() + ending;
}

/** A name that is safe inside a zip: no folder separators or control characters. */
export function safeName(name: string): string {
  const bad = new Set(Array.from('/\\:*?"<>|'));
  const clean = shorten(
    Array.from(name)
      .map((ch) => (bad.has(ch) || ch.charCodeAt(0) < " ".charCodeAt(0) ? "_" : ch))
      .join("")
      .trim(),
  );
  return clean === "" || clean === "." || clean === ".." ? "untitled" : clean;
}

/** Give each path in the zip a unique name by adding (2), (3)... before the extension. */
export function uniquePath(used: Map<string, number>, path: string): string {
  const seen = used.get(path) ?? 0;
  used.set(path, seen + 1);
  if (seen === 0) return path;
  const dot = path.lastIndexOf(".");
  const slash = path.lastIndexOf("/");
  const next = dot > slash ? `${path.slice(0, dot)} (${seen + 1})${path.slice(dot)}` : `${path} (${seen + 1})`;
  return uniquePath(used, next);
}
