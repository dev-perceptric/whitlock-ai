// Turn a browser's CSP violation report into one log line, without page text or query strings.

const BODY_MAX = 8192;
const FIELD_MAX = 200;
const MINUTE_MS = 60_000;
/** At most this many report lines per minute, so a broken page cannot flood the log. */
const LINES_PER_MINUTE = 60;

type Report = Record<string, unknown>;

/**
 * Line breaks and other control characters. Removing them keeps a fake report from adding fake log lines.
 * Matches: "\n", "\r", "\u001b". Rejects: "a", " ", "/".
 * Test at https://regex101.com/ with the pattern below and the "g" flag.
 */
const CONTROL_CHARS = /\n|\r|[\x00-\x1f\x7f]/g;

/** The value as one safe log line, with control characters removed. */
function oneLine(value: string): string {
  return value.replace(CONTROL_CHARS, "");
}

let windowStart = 0;
let linesInWindow = 0;

/** A URL without its query string or fragment, or the keyword the browser sent (inline, eval...). */
function bare(value: unknown): string {
  if (typeof value !== "string") return "";
  try {
    const u = new URL(value);
    return `${u.origin}${u.pathname}`.slice(0, FIELD_MAX);
  } catch {
    return value.slice(0, FIELD_MAX);
  }
}

function pick(r: Report, ...keys: string[]): unknown {
  return keys.map((k) => r[k]).find((v) => v !== undefined);
}

/** The violation inside either report format: {"csp-report": {...}} or [{type, body: {...}}]. */
function violation(json: unknown): Report | null {
  if (Array.isArray(json)) return (json.find((x) => x && typeof x === "object" && "body" in x)?.body as Report) ?? null;
  if (json && typeof json === "object" && "csp-report" in json) return (json as { "csp-report": Report })["csp-report"];
  return null;
}

export function cspReportLine(body: string, now: number): string | null {
  if (now - windowStart >= MINUTE_MS) {
    windowStart = now;
    linesInWindow = 0;
  }
  if (linesInWindow >= LINES_PER_MINUTE) return null;
  try {
    const r = violation(JSON.parse(body.slice(0, BODY_MAX)));
    if (!r) return null;
    linesInWindow += 1;
    const directive = String(pick(r, "effectiveDirective", "effective-directive", "violatedDirective", "violated-directive") ?? "").slice(0, FIELD_MAX);
    const blocked = bare(pick(r, "blockedURL", "blocked-uri"));
    const page = bare(pick(r, "documentURL", "document-uri"));
    const mode = pick(r, "disposition") === "enforce" ? "blocked" : "report-only";
    return oneLine(`csp ${mode}: ${directive} blocked ${blocked || "(inline)"} on ${page}`);
  } catch {
    return null;
  }
}
