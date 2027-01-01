import "server-only";
import { reportError } from "./error-report";
import { query } from "./db";
import { inOrg } from "./usage";

// A small job queue in Postgres. Work that must finish even if the server restarts
// (workflow runs, review tables, OCR, connector sync, backups) goes here.
// The worker claims one job at a time with FOR UPDATE SKIP LOCKED, so several
// servers can share the table. A running job updates locked_at every half minute;
// a job whose lock is older than LOCK_STALE_MS was left by a server that crashed. It is picked up again
// while it has tries left, and marked failed when it has none.
// A server that is told to stop (a deploy) hands its running jobs back first, and that costs no try.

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
  /** For jobs that bring something up to date: asking again while one runs adds another run, so a late change is not missed. */
  askAgain?: boolean;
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
// Long enough for the stopping server to be gone before another one runs the same job (Docker waits 10 seconds).
const HAND_BACK_MS = 15_000;
// Docker ends the server 10 seconds after asking it to stop.
const STOP_MS = 8000;
const CUT_OFF = "The server stopped while this was running. Please try again.";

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
            OR (j.status = 'running' AND j.attempts < j.max_attempts AND j.locked_at < now() - ($1 || ' milliseconds')::interval)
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

/** Mark jobs a crashed server left on their last try as failed, and plan the next run of those that repeat. */
async function failCutOff(): Promise<void> {
  const rows = await query<Job>(
    `UPDATE jobs SET status = 'failed', error = $2, unique_key = NULL, locked_at = NULL, updated_at = now()
      WHERE id IN (SELECT id FROM jobs WHERE status = 'running' AND attempts >= max_attempts AND locked_at < now() - ($1 || ' milliseconds')::interval FOR UPDATE SKIP LOCKED)
      RETURNING id, org_id, kind, payload, attempts, max_attempts`,
    [String(LOCK_STALE_MS), CUT_OFF],
  );
  await rows.reduce(async (prev, job) => {
    await prev;
    await callFailed(job, CUT_OFF);
    await runAgainLater(job);
  }, Promise.resolve());
}

async function callFailed(job: Job, error: string): Promise<void> {
  try {
    await handlers[job.kind]?.failed?.(job, error);
  } catch (err) {
    console.error("job failed() hook", err);
  }
}

async function runAgainLater(job: Job): Promise<void> {
  const next = handlers[job.kind]?.repeat?.(job);
  if (next) await enqueue(job.kind, job.org_id, job.payload, next);
}

async function finish(job: Job, error: string | null): Promise<void> {
  if (!error) {
    await query("UPDATE jobs SET status = 'done', error = NULL, unique_key = NULL, locked_at = NULL, updated_at = now() WHERE id = $1", [job.id]);
    return;
  }
  const last = job.attempts >= job.max_attempts;
  if (last) {
    await query("UPDATE jobs SET status = 'failed', error = $2, unique_key = NULL, locked_at = NULL, updated_at = now() WHERE id = $1", [job.id, error]);
    await callFailed(job, error);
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
  if (handler.askAgain) await query("UPDATE jobs SET unique_key = NULL WHERE id = $1", [job.id]);
  work.running.add(job.id);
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
    // Handed back while it ran: the next server runs it again.
    if (work.handedBack.has(job.id)) return;
    if (!(err instanceof JobError)) {
      console.error(`job ${job.kind} ${job.id}`, err);
      void reportError(err, { job: job.kind });
    }
    const message = err instanceof Error ? err.message : String(err);
    await finish({ ...job, attempts: handler.repeat ? job.max_attempts : job.attempts }, message.slice(0, ERROR_MAX));
  } finally {
    clearInterval(beat);
    work.running.delete(job.id);
  }
  await runAgainLater(job);
}

/** The server is stopping: take no new jobs, and put the running ones back in the queue as if this try never started. */
export async function handBackJobs(): Promise<void> {
  work.stopping = true;
  const ids = Array.from(work.running);
  if (!ids.length) return;
  ids.forEach((id) => work.handedBack.add(id));
  await query(
    `UPDATE jobs SET status = 'queued', attempts = greatest(attempts - 1, 0), locked_at = NULL, run_after = now() + ($2 || ' milliseconds')::interval, updated_at = now()
      WHERE id = ANY($1::uuid[]) AND status = 'running'`,
    [ids, String(HAND_BACK_MS)],
  );
}

/** What this server process is running now. */
const work = { running: new Set<string>(), handedBack: new Set<string>(), stopping: false };

/**
 * When the server is told to stop: hand the running jobs back, give open answers a few seconds to finish, then exit.
 * The Dockerfile sets NEXT_MANUAL_SIG_HANDLE, because Next.js would otherwise exit before the jobs are saved.
 */
export function stopCleanly(): void {
  if (!process.env.NEXT_MANUAL_SIG_HANDLE) return;
  process.once("SIGTERM", async () => {
    setTimeout(() => process.exit(0), STOP_MS);
    try {
      await handBackJobs();
    } catch (err) {
      console.error("handing jobs back", err);
    }
  });
}

/** Run jobs until none are ready. Returns how many ran. Tests call this directly. */
export async function drainJobs(limit = Number.MAX_SAFE_INTEGER): Promise<number> {
  if (limit <= 0 || work.stopping) return 0;
  await failCutOff();
  const job = await claim();
  if (!job) return 0;
  if (work.stopping) {
    // Taken just as the server was told to stop.
    work.running.add(job.id);
    await handBackJobs();
    return 0;
  }
  await runJob(job);
  return 1 + (await drainJobs(limit - 1));
}

const globalForJobs = globalThis as unknown as { __whitlockWorker?: boolean };

/** Start the worker loops once per server process. */
export function startWorker(): void {
  if (globalForJobs.__whitlockWorker || process.env.JOB_WORKER === "off") return;
  globalForJobs.__whitlockWorker = true;
  const loop = async (): Promise<void> => {
    if (work.stopping) return;
    try {
      await drainJobs();
    } catch (err) {
      console.error("job worker", err);
    }
    setTimeout(loop, POLL_MS);
  };
  Array.from({ length: Math.max(1, WORKERS) }).forEach((_, i) => setTimeout(loop, i * SECOND));
}
