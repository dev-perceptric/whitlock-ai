import "server-only";
import { enqueue, registerJob, startWorker } from "./jobs";
import { runWorkflowJob } from "./workflows";
import { runReviewJob } from "./review";
import { ocrDocument, ocrFailed } from "./ocr";
import { uploadBackups } from "./backups";

// Every kind of background job, in one place. Each payload holds ids only.

const HOUR_MS = 3_600_000;

const id = (v: unknown): string => (typeof v === "string" ? v : "");

registerJob("workflow", {
  run: (job) => runWorkflowJob(job.org_id ?? "", id(job.payload.runId)),
});

registerJob("review", {
  run: (job) => runReviewJob(job.org_id ?? "", id(job.payload.userId), id(job.payload.tableId)),
});

registerJob("ocr", {
  run: (job) => ocrDocument(job.org_id ?? "", id(job.payload.userId) || null, id(job.payload.documentId)),
  failed: (job, message) => ocrFailed(job.org_id ?? "", id(job.payload.documentId), message),
});

registerJob("backup-upload", {
  run: async () => {
    await uploadBackups();
  },
  repeat: () => ({ delayMs: HOUR_MS, uniqueKey: "backup-upload" }),
});

/** Start the worker and the jobs that repeat on their own. */
export async function startJobs(): Promise<void> {
  startWorker();
  await enqueue("backup-upload", null, {}, { uniqueKey: "backup-upload" });
}
