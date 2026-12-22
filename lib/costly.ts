import "server-only";
import { isUuid } from "./db";
import { HttpError } from "./errors";

// Rate limits on routes that call the AI or pull in files, per person and per firm, on top of the monthly token cap.
// Counts live in this server process (Whitlock runs one app process), in one-minute windows.

const MINUTE_MS = 60_000;
const TOO_MANY = 429;
const SECOND_MS = 1000;
const DEFAULT_PER_PERSON = 20;
const DEFAULT_PER_FIRM = 120;
/** Forget windows this old so the map does not grow. */
const SWEEP_EVERY = 500;

/** POST routes that cost AI tokens or bulk work. ":id" stands for any id. */
const COSTLY = new Set([
  "/api/chats",
  "/api/chats/:id/stream",
  "/api/chats/:id/plans",
  "/api/demand-sections/:id/draft",
  "/api/plans/:id/approve",
  "/api/plans/:id/resume",
  "/api/citations/check",
  "/api/documents/:id/redline",
  "/api/documents/:id/redline-plan",
  "/api/documents/:id/compare-form",
  "/api/documents/:id/full-review",
  "/api/documents/:id/terms",
  "/api/reg-watches/check",
  "/api/guest/ask",
  "/api/playbooks/draft",
  "/api/playbooks/:id/review",
  "/api/review-tables/:id/ask",
  "/api/review-tables/:id/run",
  "/api/vaults/:id/import",
  "/api/vaults/:id/import-app",
  "/api/vaults/:id/drafts",
  "/api/vaults/:id/dd-memo",
  "/api/word/ask",
  "/api/word/draft",
  "/api/word/playbook",
  "/api/word/redline",
  "/api/word/review",
  "/api/outlook/ask",
  "/api/outlook/reply",
  "/api/outlook/review",
  "/api/inbox/check",
  "/api/word/clauses/:id/fit",
  "/api/documents/:id/checklist",
  "/api/vaults/:id/document-sets",
  "/api/vaults/:id/facts/read",
  "/api/vaults/:id/facts/ask",
  "/api/documents/:id/market",
  "/api/documents/:id/translate",
  "/api/translate",
  "/api/workflows/:id/run",
  "/api/workflows/build",
  "/api/workflows/improve-step",
  "/api/workflows/test-run",
  "/api/workflow-runs/:id/retry",
]);

/** The route pattern for a path: ids become ":id". */
export function routePattern(path: string): string {
  return path
    .split("/")
    .map((part) => (isUuid(part) ? ":id" : part))
    .join("/");
}

export function isCostly(method: string, path: string): boolean {
  return method === "POST" && COSTLY.has(routePattern(path));
}

const envNumber = (name: string, fallback: number): number => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

type Window = { start: number; count: number };
const windows = new Map<string, Window>();
let calls = 0;

function sweep(now: number): void {
  calls += 1;
  if (calls % SWEEP_EVERY !== 0) return;
  Array.from(windows.entries())
    .filter(([, w]) => now - w.start >= MINUTE_MS)
    .forEach(([k]) => windows.delete(k));
}

/** Count one request for each key. Returns the seconds to wait when any key is over its limit, else 0. */
export function take(keys: { key: string; limit: number }[], now: number): number {
  sweep(now);
  const current = keys.map(({ key, limit }) => {
    const w = windows.get(key);
    const fresh = !w || now - w.start >= MINUTE_MS;
    return { key, limit, w: fresh ? { start: now, count: 0 } : w };
  });
  const over = current.find(({ w, limit }) => w.count >= limit);
  if (over) return Math.max(1, Math.ceil((over.w.start + MINUTE_MS - now) / SECOND_MS));
  current.forEach(({ key, w }) => windows.set(key, { start: w.start, count: w.count + 1 }));
  return 0;
}

/** Throw 429 when this person or this firm has sent too many costly requests this minute. */
export function assertCostlyLimit(req: Request, orgId: string, personKey: string): void {
  if (!isCostly(req.method, new URL(req.url).pathname)) return;
  const wait = take(
    [
      { key: `p:${personKey}`, limit: envNumber("RATE_PER_PERSON_MINUTE", DEFAULT_PER_PERSON) },
      { key: `f:${orgId}`, limit: envNumber("RATE_PER_FIRM_MINUTE", DEFAULT_PER_FIRM) },
    ],
    Date.now(),
  );
  if (wait > 0) throw new RateLimitError(wait);
}

export class RateLimitError extends HttpError {
  constructor(public retryAfter: number) {
    super(TOO_MANY, `Too many requests at once. Wait ${retryAfter} seconds and try again.`);
  }
}
