import { parentPort, workerData } from "node:worker_threads";
import { parseMail } from "./mail";
import type { ReadJob, Reply } from "./parse-away";
import { cutPages, readFile } from "./parse-file";
import { readWordAll } from "./word-text";

// Runs in its own thread: reads one file, sends back its words, and ends.

async function run(job: ReadJob): Promise<unknown> {
  const data = Buffer.from(job.data);
  if (job.kind === "slice") return cutPages(data, job.pages);
  if (job.kind === "word") return readWordAll(data);
  return job.kind === "mail" ? parseMail(job.filename, data) : readFile(data, job.mime);
}

const answer = (reply: Reply) => parentPort?.postMessage(reply);

run(workerData as ReadJob).then(
  (value) => answer({ ok: true, value }),
  (err: unknown) => answer({ ok: false, error: err instanceof Error ? err.message : "Could not read this file." }),
);
