import { existsSync } from "node:fs";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { BAD_REQUEST, HttpError } from "./errors";
import type { ParsedMail } from "./mail";
import type { FileType } from "./parse-file";
import type { WordFile } from "./word-text";

// Files come from outside the firm, and a broken or hostile one can loop forever or eat all
// the memory. So each file is read in its own thread, with a time and memory limit. If that
// thread dies, only that file fails.

export type ReadJob = { kind: "pages"; mime: FileType; data: Buffer } | { kind: "mail"; filename: string; data: Buffer } | { kind: "slice"; pages: number[]; data: Buffer } | { kind: "word"; data: Buffer };
type Answer<J extends ReadJob> = J extends { kind: "mail" } ? ParsedMail : J extends { kind: "slice" } ? Buffer : J extends { kind: "word" } ? WordFile : string[];
export type Reply = { ok: true; value: unknown } | { ok: false; error: string };
type Limits = { script?: string; ms?: number; heapMb?: number };

/** `npm run build` makes this file from lib/parse-worker.ts. */
const SCRIPT = path.join(/* turbopackIgnore: true */ process.cwd(), "scripts", "parse-worker.out.mjs");
const READ_MS = 180_000;
const HEAP_MB = 1024;
/** Files read at once. The rest wait their turn. */
const AT_ONCE = 2;

let running = 0;
const line: (() => void)[] = [];

/** Whether the reader has been built. Without it (in development and tests) files are read in the main thread. */
export const canReadAway = (): boolean => existsSync(SCRIPT);

export async function runAway<J extends ReadJob>(job: J, limits: Limits = {}): Promise<Answer<J>> {
  if (running >= AT_ONCE) await new Promise<void>((go) => line.push(go));
  else running += 1;
  try {
    return await read(job, limits);
  } finally {
    // Hand the place to the next file, or give it back.
    const next = line.shift();
    if (next) next();
    else running -= 1;
  }
}

function read<J extends ReadJob>(job: J, { script = SCRIPT, ms = READ_MS, heapMb = HEAP_MB }: Limits): Promise<Answer<J>> {
  return new Promise((resolve, reject) => {
    // The copy is moved to the thread, and the caller keeps its own.
    const data = new Uint8Array(job.data);
    const worker = new Worker(script, { workerData: { ...job, data }, transferList: [data.buffer], resourceLimits: { maxOldGenerationSizeMb: heapMb }, env: {} });
    const timer = setTimeout(() => done(() => reject(new HttpError(BAD_REQUEST, "This file took too long to read. Try splitting it into smaller files."))), ms);
    const done = (finish: () => void) => {
      clearTimeout(timer);
      finish();
      void worker.terminate();
    };
    worker.once("message", (r: Reply) => done(() => (r.ok ? resolve(asBuffers(r.value) as Answer<J>) : reject(new Error(r.error)))));
    worker.once("error", (err: Error & { code?: string }) =>
      done(() => reject(err.code === "ERR_WORKER_OUT_OF_MEMORY" ? new HttpError(BAD_REQUEST, "This file is too large to read. Try splitting it into smaller files.") : err)),
    );
    worker.once("exit", () => done(() => reject(new Error("The file reader stopped early."))));
  });
}

/** Buffers arrive from a thread as plain byte arrays. */
function asBuffers(value: unknown): unknown {
  if (Array.isArray(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  const mail = value as ParsedMail;
  if (!Array.isArray(mail.attachments)) return value;
  return { ...mail, attachments: mail.attachments.map((a) => ({ ...a, data: Buffer.from(a.data) })) };
}
