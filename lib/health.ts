import "server-only";
import { query } from "./db";
import { deleteFile, getFile, putFile } from "./storage";
import { nangoUp } from "./nango";

// The health check behind /api/health: database, file storage and job queue.

const TIMEOUT_MS = 5000;
/** A queued job this many minutes past its start time means the worker is stuck. */
const STUCK_MINUTES = 15;
const HEALTH_KEY = "health/check";

/** nango is left out when Nango is not set up. It does not change ok: a down Nango only stops connected apps. */
export type Health = { ok: boolean; database: boolean; storage: boolean; jobs: boolean; nango?: boolean };

async function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function passes(check: () => Promise<boolean>): Promise<boolean> {
  try {
    return await within(TIMEOUT_MS, check());
  } catch {
    return false;
  }
}

export async function healthCheck(): Promise<Health> {
  const [database, storage, jobs] = await Promise.all([
    passes(async () => (await query<{ one: number }>("SELECT 1 AS one"))[0]?.one === 1),
    passes(async () => {
      const stamp = String(Date.now());
      await putFile(HEALTH_KEY, Buffer.from(stamp));
      const back = (await getFile(HEALTH_KEY)).toString();
      await deleteFile(HEALTH_KEY);
      return back === stamp;
    }),
    passes(async () => {
      const r = await query<{ n: string }>(
        "SELECT count(*) AS n FROM jobs WHERE status = 'queued' AND run_after < now() - make_interval(mins => $1)",
        [STUCK_MINUTES],
      );
      return Number(r[0]?.n ?? 0) === 0;
    }),
  ]);
  const nango = await nangoUp();
  return { ok: database && storage && jobs, database, storage, jobs, ...(nango === null ? {} : { nango }) };
}
