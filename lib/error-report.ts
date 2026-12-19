// Send server errors to an error tracker (Sentry, or anything that takes Sentry's envelope format: GlitchTip, Bugsink).
// Set SENTRY_DSN to turn it on. Only the error's type, where it happened in our code and the route are sent.
// Error messages are left out: they can hold client names, document text or email addresses.

import crypto from "node:crypto";

const STACK_LINES = 30;
const FIELD_MAX = 200;
const TIMEOUT_MS = 3000;

export type ErrorContext = { route?: string; method?: string; job?: string; status?: number };

type Dsn = { url: string; key: string };

/** Parse a DSN like https://KEY@o1.ingest.sentry.io/123 into the envelope URL and key. */
export function parseDsn(dsn: string): Dsn | null {
  try {
    const u = new URL(dsn);
    const project = u.pathname.split("/").filter(Boolean).pop();
    if (!u.username || !project) return null;
    return { url: `${u.protocol}//${u.host}/api/${project}/envelope/`, key: u.username };
  } catch {
    return null;
  }
}

/** Stack frames only: "at fn (file:line:col)" lines, with the message line dropped and paths cut to the app. */
export function frames(err: unknown): string[] {
  const stack = err instanceof Error ? (err.stack ?? "") : "";
  return stack
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("at "))
    .slice(0, STACK_LINES)
    .map((l) => {
      const cut = l.indexOf("/.next/");
      const app = l.indexOf("/app/");
      const from = [cut, app].filter((i) => i >= 0).sort((a, b) => a - b)[0];
      return from === undefined ? l.slice(0, FIELD_MAX) : `at ${l.slice(from).slice(0, FIELD_MAX)}`;
    });
}

/** The error's class name and code, never its message. */
export function errorType(err: unknown): string {
  if (!(err instanceof Error)) return typeof err;
  const code = (err as Error & { code?: unknown }).code;
  return typeof code === "string" || typeof code === "number" ? `${err.name} (${code})` : err.name;
}

/** Strip a route to its path, with ids replaced, so no query text or names go out. */
export function cleanRoute(route: string | undefined): string | undefined {
  if (!route) return undefined;
  const path = route.split("?")[0].split("#")[0];
  return path
    .split("/")
    .map((p) => (p.length >= "0000000000000000".length || Array.from(p).some((ch) => ch >= "0" && ch <= "9") ? ":id" : p))
    .join("/")
    .slice(0, FIELD_MAX);
}

export function buildEvent(err: unknown, ctx: ErrorContext, now = new Date()) {
  const type = errorType(err);
  const stack = frames(err);
  return {
    event_id: crypto.randomUUID().replaceAll("-", ""),
    timestamp: now.toISOString(),
    platform: "node",
    level: "error",
    environment: process.env.APP_ENV ?? process.env.NODE_ENV ?? "production",
    release: process.env.APP_RELEASE ?? undefined,
    transaction: cleanRoute(ctx.route) ?? ctx.job,
    tags: { method: ctx.method, job: ctx.job, status: ctx.status === undefined ? undefined : String(ctx.status) },
    exception: { values: [{ type, value: "(message not sent)", stacktrace: { frames: stack.reverse().map((f) => ({ function: f })) } }] },
    fingerprint: [type, stack[0] ?? "", cleanRoute(ctx.route) ?? ctx.job ?? ""],
  };
}

/** Report one error. Never throws and never waits more than 3 seconds. */
export async function reportError(err: unknown, ctx: ErrorContext = {}): Promise<void> {
  const dsn = parseDsn(process.env.SENTRY_DSN ?? "");
  if (!dsn) return;
  const event = buildEvent(err, ctx);
  const body = [JSON.stringify({ event_id: event.event_id, sent_at: event.timestamp }), JSON.stringify({ type: "event" }), JSON.stringify(event)].join("\n");
  try {
    await fetch(dsn.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${dsn.key}, sentry_client=whitlock/1.0`,
      },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // The tracker being down must not break the app.
  }
}
