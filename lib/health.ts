import "server-only";
import { randomUUID } from "node:crypto";
import { query } from "./db";
import { browserUploadsReady, deleteFile, getFile, putFile } from "./storage";
import { nangoUp } from "./nango";

// The health check behind /api/health: database, file storage and job queue.

const TIMEOUT_MS = 5000;
/** A queued job this many minutes past its start time means the worker is stuck. */
const STUCK_MINUTES = 15;
// Slashes at the end of an address. Matches "/" in "https://app.example.com/"; rejects "https://app.example.com".
// https://regex101.com/?regex=%5C%2F%2B%24&testString=https%3A%2F%2Fapp.example.com%2F
const TRAILING_SLASH = /\/+$/;

/**
 * nango is left out when Nango is not set up. browserUploads is left out with local disk storage.
 * Neither changes ok: a down Nango only stops connected apps, and a missing bucket CORS rule only
 * stops uploads from the browser.
 */
export type Health = { ok: boolean; database: boolean; storage: boolean; jobs: boolean; nango?: boolean; browserUploads?: boolean };

/** With cloud storage: the bucket allows uploads from the app's address. Null with local disk. */
export async function browserUploadsCheck(): Promise<boolean | null> {
  const origin = (process.env.APP_URL ?? "").replace(TRAILING_SLASH, "");
  if (!origin) return null;
  try {
    return await within(TIMEOUT_MS, browserUploadsReady(origin));
  } catch {
    return false;
  }
}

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
      // Its own file, so checks that run at the same time don't read or delete each other's.
      const key = `health/${randomUUID()}`;
      try {
        await putFile(key, Buffer.from(stamp));
        return (await getFile(key)).toString() === stamp;
      } finally {
        await deleteFile(key);
      }
    }),
    passes(async () => {
      const r = await query<{ n: string }>(
        "SELECT count(*) AS n FROM jobs WHERE status = 'queued' AND run_after < now() - make_interval(mins => $1)",
        [STUCK_MINUTES],
      );
      return Number(r[0]?.n ?? 0) === 0;
    }),
  ]);
  const [nango, browserUploads] = await Promise.all([nangoUp(), browserUploadsCheck()]);
  return { ok: database && storage && jobs, database, storage, jobs, ...(nango === null ? {} : { nango }), ...(browserUploads === null ? {} : { browserUploads }) };
}
