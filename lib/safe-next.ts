const HERE = "http://here.invalid";

/** Only paths inside this site, so a "next" link cannot send people elsewhere. Read the way a browser reads it, which skips tabs and line breaks. */
export function safeNext(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return "/chat";
  try {
    return new URL(value, HERE).origin === HERE ? value : "/chat";
  } catch {
    return "/chat";
  }
}
