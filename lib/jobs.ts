import "server-only";
import { reportError } from "./error-report";
import { query } from "./db";
import { inOrg } from "./usage";

// A small job queue in Postgres. Work that must finish even if the server restarts
// (workflow runs, review tables, OCR, connector sync, backups) goes here.
// The worker claims one job at a time with FOR UPDATE SKIP LOCKED, so several
// servers can share the table. A running job updates locked_at every half minute;
// a job whose lock is older than LOCK_STALE_MS was left by a stopped server and is picked up again.

export type Job = {
  id: string;
  org_id: string | null;
  kind: string;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
};

export type JobHandler = {
  run: (job: Job) => Promise<void>;
  /** Called once when the job has failed for the last time. */
  failed?: (job: Job, message: string) => Promise<void>;
  /** For jobs that repeat: when and under which key to run again after this one ends. */
  repeat?: (job: Job) => { delayMs: number; uniqueKey: string } | null;
};

const SECOND = 1000;
const DEFAULT_STALE_MS = 300_000;
const BEATS_PER_STALE = 3;
// How long a lock may go without a heartbeat before another worker takes the job.
const LOCK_STALE_MS = Number(process.env.JOB_LOCK_STALE_MS ?? DEFAULT_STALE_MS) || DEFAULT_STALE_MS;
const HEARTBEAT_MS = Math.floor(LOCK_STALE_MS / BEATS_PER_STALE);
const POLL_MS = 2000;
const RETRY_BASE_MS = 30_000;
const BACKOFF = 2;
const ERROR_MAX = 1000;
const DEFAULT_WORKERS = 6;
const DEFAULT_ATTEMPTS = 3;
const WORKERS = Number(process.env.JOB_WORKERS) || DEFAULT_WORKERS;

const handlers: Record<string, JobHandler> = {};

export function registerJob(kind: string, handler: JobHandler): void {
  handlers[kind] = handler;
}

export type EnqueueOptions = { delayMs?: number; uniqueKey?: string; maxAttempts?: number };

/**
 * Add a job. With uniqueKey, nothing is added while a job with that key is still
 * waiting or running; the call then returns null.
 */
export async function enqueue(kind: string, orgId: string | null, payload: Record<string, unknown>, opts: EnqueueOptions = {}): Promise<string | null> {
  const rows = await query<{ id: string }>(
    `INSERT INTO jobs (org_id, kind, payload, run_after, unique_key, max_attempts)
     VALUES ($1, $2, $3, now() + ($4 || ' milliseconds')::interval, $5, $6)
     ON CONFLICT (unique_key) DO NOTHING RETURNING id`,
    [orgId, kind, JSON.stringify(payload), String(opts.delayMs ?? 0), opts.uniqueKey ?? null, opts.maxAttempts ?? DEFAULT_ATTEMPTS],
  );
  return rows[0]?.id ?? null;
}

export type JobStatus = { status: string; error: string | null; updated_at: Date };

/** The newest job with this key (for "is it still running?" checks). */
export async function jobByKey(uniqueKey: string): Promise<JobStatus | null> {
  const rows = await query<JobStatus>("SELECT status, error, updated_at FROM jobs WHERE unique_key = $1", [uniqueKey]);
  return rows[0] ?? null;
}

/** The newest job of a kind whose payload has this field value, for one firm. */
export async function latestJob(orgId: string, kind: string, field: string, value: string): Promise<JobStatus | null> {
  const rows = await query<JobStatus>(
    "SELECT status, error, updated_at FROM jobs WHERE org_id = $1 AND kind = $2 AND payload->>$3 = $4 ORDER BY created_at DESC LIMIT 1",
    [orgId, kind, field, value],
  );
  return rows[0] ?? null;
}

async function claim(): Promise<Job | null> {
  const rows = await query<Job>(
    `UPDATE jobs SET status = 'running', locked_at = now(), attempts = attempts + 1, updated_at = now()
      WHERE id = (
        SELECT j.id FROM jobs j
         WHERE (j.status = 'queued' AND j.run_after <= now())
            OR (j.status = 'running' AND j.locked_at < now() - ($1 || ' milliseconds')::interval)
         -- Fair between firms: the firm with the fewest jobs running goes first, so one big
         -- upload does not hold up another firm's single file. Then oldest first.
         ORDER BY (SELECT count(*) FROM jobs r WHERE r.status = 'running' AND r.org_id IS NOT DISTINCT FROM j.org_id), j.run_after
         FOR UPDATE SKIP LOCKED
         LIMIT 1)
      RETURNING id, org_id, kind, payload, attempts, max_attempts`,
    [String(LOCK_STALE_MS)],
  );
  return rows[0] ?? null;
}

async function finish(job: Job, error: string | null): Promise<void> {
  if (!error) {
    await query("UPDATE jobs SET status = 'done', error = NULL, unique_key = NULL, locked_at = NULL, updated_at = now() WHERE id = $1", [job.id]);
    return;
  }
  const last = job.attempts >= job.max_attempts;
  if (last) {
    await query("UPDATE jobs SET status = 'failed', error = $2, unique_key = NULL, locked_at = NULL, updated_at = now() WHERE id = $1", [job.id, error]);
    try {
      await handlers[job.kind]?.failed?.(job, error);
    } catch (err) {
      console.error("job failed() hook", err);
    }
    return;
  }
  const wait = RETRY_BASE_MS * BACKOFF ** (job.attempts - 1);
  await query(
    "UPDATE jobs SET status = 'queued', error = $2, locked_at = NULL, run_after = now() + ($3 || ' milliseconds')::interval, updated_at = now() WHERE id = $1",
    [job.id, error, String(wait)],
  );
}

/** A job error the user should see as it is. Other errors are logged and shown as a general message. */
export class JobError extends Error {}

async function runJob(job: Job): Promise<void> {
  const handler = handlers[job.kind];
  if (!handler) {
    await finish({ ...job, attempts: job.max_attempts }, `No handler for job kind "${job.kind}".`);
    return;
  }
  const beat = setInterval(async () => {
    try {
      await query("UPDATE jobs SET locked_at = now() WHERE id = $1 AND status = 'running'", [job.id]);
    } catch {
      // The next beat tries again.
    }
  }, HEARTBEAT_MS);
  try {
    await (job.org_id ? inOrg(job.org_id, () => handler.run(job), typeof job.payload.userId === "string" ? job.payload.userId : null) : handler.run(job));
    await finish(job, null);
  } catch (err) {
    if (!(err instanceof JobError)) {
      console.error(`job ${job.kind} ${job.id}`, err);
      void reportError(err, { job: job.kind });
    }
    const message = err instanceof Error ? err.message : String(err);
    await finish({ ...job, attempts: handler.repeat ? job.max_attempts : job.attempts }, message.slice(0, ERROR_MAX));
  } finally {
    clearInterval(beat);
  }
  const next = handler.repeat?.(job);
  if (next) await enqueue(job.kind, job.org_id, job.payload, next);
}

/** Run jobs until none are ready. Returns how many ran. Tests call this directly. */
export async function drainJobs(limit = Number.MAX_SAFE_INTEGER): Promise<number> {
  if (limit <= 0) return 0;
  const job = await claim();
  if (!job) return 0;
  await runJob(job);
  return 1 + (await drainJobs(limit - 1));
}

const globalForJobs = globalThis as unknown as { __whitlockWorker?: boolean };

/** Start the worker loops once per server process. */
export function startWorker(): void {
  if (globalForJobs.__whitlockWorker || process.env.JOB_WORKER === "off") return;
  globalForJobs.__whitlockWorker = true;
  const loop = async (): Promise<void> => {
    try {
      await drainJobs();
    } catch (err) {
      console.error("job worker", err);
    }
    setTimeout(loop, POLL_MS);
  };
  Array.from({ length: Math.max(1, WORKERS) }).forEach((_, i) => setTimeout(loop, i * SECOND));
}
