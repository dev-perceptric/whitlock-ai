import "server-only";
import { openBilling, syncRenewal, syncSeats } from "./billing";
import { enqueue, registerJob, startWorker, stopCleanly } from "./jobs";
import { runWorkflowJob, workflowFailed } from "./workflows";
import { rerunCell, runReviewJob, type CellRef } from "./review";
import { planFailed, runPlanJob } from "./task-plans";
import { ocrDocument, ocrFailed } from "./ocr";
import { uploadBackups } from "./backups";
import { syncOrg } from "./connectors";
import { syncDmsLinks } from "./dms";
import { indexFirm, indexMarket, MARKET_EVERY_MS, marketPerType } from "./market";
import { syncApps } from "./nango-files";
import { runUploadItem, uploadItemFailed } from "./uploads";
import { embedDocument } from "./embed";
import { rereadAll, rereadFirm } from "./reread";
import { readContract } from "./contract-terms";
import { documentSetFailed, runDocumentSet } from "./document-set";
import { factsFailed, runFacts } from "./facts";
import { syncAfterReading } from "./request-store";
import { DOCKET_EVERY_MS, docketJob, syncDocket } from "./dockets";
import { ALERTS_EVERY_MS, dateAlertsJob } from "./date-alerts";
import { TRIAGE_EVERY_MS, triageJob } from "./inbox-triage";
import { regWatchJob } from "./reg-watch";
import { inScope } from "./usage";
import { sendTrialEmails } from "./trial-emails";
import { buildExport, exportFailed, nightlyCleanup, NIGHTLY_MS } from "./data-controls";

// Every kind of background job, in one place. Each payload holds ids only.

const HOUR_MS = 3_600_000;

const id = (v: unknown): string => (typeof v === "string" ? v : "");

registerJob("billing-seats", {
  run: (job) => syncSeats(job.org_id ?? ""),
  askAgain: true,
});

// A firm is closing or staying: Stripe stops or keeps renewing its plan.
registerJob("billing-renewal", {
  run: (job) => syncRenewal(job.org_id ?? ""),
  askAgain: true,
});

registerJob("workflow", {
  run: (job) => inScope({ runId: id(job.payload.runId) }, () => runWorkflowJob(job.org_id ?? "", id(job.payload.runId))),
  failed: (job, message) => workflowFailed(job.org_id ?? "", id(job.payload.runId), message),
});

registerJob("upload-item", {
  run: (job) => runUploadItem(job.org_id ?? "", id(job.payload.itemId), id(job.payload.userId)),
  failed: (job) => uploadItemFailed(job.org_id ?? "", id(job.payload.itemId)),
});

registerJob("embed", {
  run: async (job) => {
    await embedDocument(job.org_id ?? "", id(job.payload.documentId));
  },
});

// Word files saved before automatic clause numbers could be read: read them again, once.
registerJob("reread-word-all", { run: () => rereadAll() });
registerJob("reread-word", { run: (job) => rereadFirm(job.org_id ?? "") });

registerJob("task-plan", {
  run: (job) => inScope({ planId: id(job.payload.planId) }, () => runPlanJob(job.org_id ?? "", id(job.payload.planId))),
  failed: (job, message) => planFailed(job.org_id ?? "", id(job.payload.planId), message),
});

registerJob("review", {
  run: (job) => {
    const table = [job.org_id ?? "", id(job.payload.userId), id(job.payload.tableId)] as const;
    // With `cell`, only that cell is read again. Without it, the whole table is filled.
    const cell = job.payload.cell as CellRef | undefined;
    return inScope({ tableId: table[2] }, () => (cell ? rerunCell(...table, cell) : runReviewJob(...table)));
  },
});

registerJob("ocr", {
  run: (job) => inScope({ documentId: id(job.payload.documentId), task: "Scanned files" }, () => ocrDocument(job.org_id ?? "", id(job.payload.userId) || null, id(job.payload.documentId))),
  failed: (job, message) => ocrFailed(job.org_id ?? "", id(job.payload.documentId), message),
});

registerJob("contract-terms", {
  run: async (job) => {
    await inScope({ documentId: id(job.payload.documentId), task: "Contract terms" }, () => readContract(job.org_id ?? "", id(job.payload.documentId)));
  },
});

registerJob("document-set", {
  run: (job) => runDocumentSet(job.org_id ?? "", id(job.payload.setId)),
  failed: (job, message) => documentSetFailed(job.org_id ?? "", id(job.payload.setId), message),
});

registerJob("facts", {
  run: async (job) => {
    await runFacts(job.org_id ?? "", id(job.payload.runId));
    await syncAfterReading(job.org_id ?? "", id(job.payload.runId));
  },
  failed: (job, message) => factsFailed(job.org_id ?? "", id(job.payload.runId), message),
});

// One docket, right after it is linked or when someone clicks "Check now".
registerJob("docket-sync", {
  run: async (job) => {
    await syncDocket(job.org_id ?? "", id(job.payload.linkId));
  },
});

// Every linked docket, every 6 hours.
registerJob("docket-sync-all", {
  run: () => docketJob(),
  repeat: () => ({ delayMs: DOCKET_EVERY_MS, uniqueKey: "docket-sync-all" }),
});

registerJob("backup-upload", {
  run: async () => {
    await uploadBackups();
  },
  repeat: () => ({ delayMs: HOUR_MS, uniqueKey: "backup-upload" }),
});

// Linked Google Drive, OneDrive, iManage and NetDocuments files: check for new versions every hour, per firm.
registerJob("connector-sync", {
  run: async (job) => {
    // New files in linked iManage and NetDocuments workspaces first, then new versions of every linked file.
    await syncDmsLinks(job.org_id ?? "");
    await syncOrg(job.org_id ?? "");
    await syncApps(job.org_id ?? "");
  },
  repeat: (job) => (job.payload.once ? null : { delayMs: HOUR_MS, uniqueKey: `sync:${job.org_id}` }),
});

registerJob("data-export", {
  run: (job) => buildExport(job.org_id ?? "", id(job.payload.exportId)),
  failed: (job, message) => exportFailed(job.org_id ?? "", id(job.payload.exportId), message),
});

// Trial emails: day 1, day 7, 3 days before the trial ends and when it has ended. Checked every hour.
registerJob("trial-emails", {
  run: async () => {
    await sendTrialEmails();
  },
  repeat: () => ({ delayMs: HOUR_MS, uniqueKey: "trial-emails" }),
});

// Retention rules, firms past their 30 days, and old export files.
registerJob("nightly-cleanup", {
  run: () => nightlyCleanup(),
  repeat: () => ({ delayMs: NIGHTLY_MS, uniqueKey: "nightly-cleanup" }),
});

// Contract date alerts (90, 30 and 7 days before) and regulation watch, once a day.
registerJob("date-alerts", {
  run: () => dateAlertsJob(),
  repeat: () => ({ delayMs: ALERTS_EVERY_MS, uniqueKey: "date-alerts" }),
});

// Inbox triage: each person's new Microsoft 365 email, once a day.
registerJob("inbox-triage", {
  run: () => triageJob(),
  repeat: () => ({ delayMs: TRIAGE_EVERY_MS, uniqueKey: "inbox-triage" }),
});

registerJob("reg-watch", {
  run: () => regWatchJob(),
  repeat: () => ({ delayMs: ALERTS_EVERY_MS, uniqueKey: "reg-watch" }),
});

// The firm's own contracts, read for the clause comparison.
registerJob("clause-index", { run: async (job) => void (await indexFirm(job.org_id ?? "")) });

// Public contracts from EDGAR for the market comparison. Off unless MARKET_INDEX_PER_TYPE is set,
// because reading each contract with the AI costs money. `once` runs come from the staff page.
registerJob("market-index", {
  run: async (job) => void (await indexMarket(Number(job.payload.perType ?? marketPerType()))),
  repeat: (job) => (job.payload.once || !marketPerType() ? null : { delayMs: MARKET_EVERY_MS, uniqueKey: "market-index" }),
});

/** Start the worker and the jobs that repeat on their own. */
export async function startJobs(): Promise<void> {
  stopCleanly();
  await openBilling();
  startWorker();
  await enqueue("backup-upload", null, {}, { uniqueKey: "backup-upload" });
  await enqueue("nightly-cleanup", null, {}, { uniqueKey: "nightly-cleanup", delayMs: HOUR_MS });
  await enqueue("reread-word-all", null, {}, { uniqueKey: "reread-word-all" });
  await enqueue("trial-emails", null, {}, { uniqueKey: "trial-emails" });
  await enqueue("date-alerts", null, {}, { uniqueKey: "date-alerts", delayMs: HOUR_MS });
  await enqueue("reg-watch", null, {}, { uniqueKey: "reg-watch", delayMs: HOUR_MS });
  await enqueue("inbox-triage", null, {}, { uniqueKey: "inbox-triage", delayMs: HOUR_MS });
  await enqueue("docket-sync-all", null, {}, { uniqueKey: "docket-sync-all", delayMs: HOUR_MS });
  if (marketPerType()) await enqueue("market-index", null, {}, { uniqueKey: "market-index", delayMs: HOUR_MS });
}
