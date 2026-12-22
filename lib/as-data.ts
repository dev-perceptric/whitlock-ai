// Text made safe to put inside our own tags in an AI prompt. Works in the browser too.

export function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

/**
 * Text from a file, email or web page, made safe to put between our own tags. A file that contains
 * "</source>" or "<document>" could otherwise pretend its words are ours. Quote matching treats "\u2039" as "<".
 */
export function asData(s: string): string {
  // Matches "<" before a letter or a slash: "</source>", "<p>". Skips "a < b" and "<5%".
  // https://regex101.com/?regex=%3C(%3F%3D%5B%2Fa-z%5D)&flags=gi&testString=%3C%2Fsource%3E%20a%20%3C%20b%20%3C5%25
  return s.replace(/<(?=[/a-z])/gi, "\u2039");
}
