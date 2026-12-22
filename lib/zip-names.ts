const NAME_MAX = 120;

/** A name that is safe inside a zip: no folder separators or control characters. */
export function safeName(name: string): string {
  const bad = new Set(Array.from('/\\:*?"<>|'));
  const clean = Array.from(name)
    .map((ch) => (bad.has(ch) || ch.charCodeAt(0) < " ".charCodeAt(0) ? "_" : ch))
    .join("")
    .trim()
    .slice(0, NAME_MAX);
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
