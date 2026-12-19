import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { deleteFile, listFiles, putFile, storageKind } from "./storage";

// The "backup" service in deploy/docker-compose.yaml writes a database dump to
// BACKUP_DIR every night and keeps 30 days. When files live in cloud storage,
// this job copies each new dump there too (under backups/), so a lost server
// does not lose the backups, and removes copies older than KEEP_DAYS.

const KEEP_DAYS = 30;
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const PREFIX = "backups/";
// Accepts: a dump name, as in "whitlock-20261219.dump". Rejects: other files, as in "notes.txt".
// https://regex101.com/?regex=%5Ewhitlock-(%5Cd%7B8%7D)%5C.dump%24&testString=whitlock-20261219.dump
const DUMP_RE = /^whitlock-(\d{8})\.dump$/;

/** The date in a dump's name, or null. */
export function dumpDate(name: string): Date | null {
  const m = name.match(DUMP_RE);
  if (!m) return null;
  const d = m[1];
  const iso = `${d.slice(0, "yyyy".length)}-${d.slice("yyyy".length, "yyyymm".length)}-${d.slice("yyyymm".length)}T00:00:00Z`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Dumps older than KEEP_DAYS, as of now. */
export function expired(names: string[], now: Date): string[] {
  return names.filter((n) => {
    const d = dumpDate(path.basename(n));
    return !!d && now.getTime() - d.getTime() > KEEP_DAYS * DAY_MS;
  });
}

export async function uploadBackups(): Promise<{ uploaded: string[]; removed: string[] }> {
  const dir = process.env.BACKUP_DIR;
  if (!dir || storageKind() !== "s3") return { uploaded: [], removed: [] };
  const local = (await fs.readdir(/*turbopackIgnore: true*/ dir).catch(() => [] as string[])).filter((n) => DUMP_RE.test(n));
  const remote = await listFiles(PREFIX);
  const have = new Set(remote.map((k) => k.slice(PREFIX.length)));
  // Tonight's dump may still be being written; copy files that are at least a minute old.
  const minuteAgo = Date.now() - MINUTE_MS;
  const todo = (
    await Promise.all(
      local
        .filter((n) => !have.has(n))
        .map(async (n) => ((await fs.stat(/*turbopackIgnore: true*/ path.join(dir, n))).mtimeMs < minuteAgo ? n : null)),
    )
  ).filter((n): n is string => !!n);
  await todo.reduce(async (prev, n) => {
    await prev;
    await putFile(PREFIX + n, await fs.readFile(/*turbopackIgnore: true*/ path.join(dir, n)));
  }, Promise.resolve());
  const old = expired(remote, new Date());
  await Promise.all(old.map((k) => deleteFile(k)));
  return { uploaded: todo, removed: old };
}
