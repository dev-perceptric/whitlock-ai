const DAYS_VALID = 365;
const DAY_MS = 86_400_000;

/** How to report a security problem (RFC 9116). */
export function GET(): Response {
  const expires = new Date(Date.now() + DAYS_VALID * DAY_MS).toISOString();
  const base = process.env.APP_URL ?? "https://app.askwhitlock.com";
  const text = [
    "Contact: mailto:security@askwhitlock.com",
    `Expires: ${expires}`,
    "Preferred-Languages: en",
    `Policy: ${base}/trust`,
    "",
  ].join("\n");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
