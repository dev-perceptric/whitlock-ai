import "server-only";
import { syncSeats } from "./billing";
import { enqueue, registerJob, startWorker } from "./jobs";
import { runWorkflowJob } from "./workflows";
import { runReviewJob } from "./review";
import { ocrDocument, ocrFailed } from "./ocr";
import { uploadBackups } from "./backups";
import { syncOrg } from "./connectors";

// Every kind of background job, in one place. Each payload holds ids only.

const HOUR_MS = 3_600_000;

const id = (v: unknown): string => (typeof v === "string" ? v : "");

registerJob("billing-seats", {
  run: (job) => syncSeats(job.org_id ?? ""),
});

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

// Linked Google Drive and OneDrive files: check for new versions every hour, per firm.
registerJob("connector-sync", {
  run: async (job) => {
    await syncOrg(job.org_id ?? "");
  },
  repeat: (job) => (job.payload.once ? null : { delayMs: HOUR_MS, uniqueKey: `sync:${job.org_id}` }),
});

/** Start the worker and the jobs that repeat on their own. */
export async function startJobs(): Promise<void> {
  startWorker();
  await enqueue("backup-upload", null, {}, { uniqueKey: "backup-upload" });
}
