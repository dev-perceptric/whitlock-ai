import "server-only";
import { isUuid, withOrg } from "./db";
import { audit } from "./audit";
import { reviewCell, AiError } from "./ai";
import { getDocumentPages } from "./vaults";
import { vaultAccess } from "./access";
import { enqueue, JobError, latestJob } from "./jobs";

export async function getReviewTable(orgId: string, userId: string, tableId: string, need: "see" | "edit" = "see") {
  if (!isUuid(tableId)) return null;
  return withOrg(orgId, async (db) => {
    const t0 = await db.query<{ vault_id: string }>("SELECT vault_id FROM review_tables WHERE id = $1", [tableId]);
    if (!t0.rows.length || !(await vaultAccess(db, userId, t0.rows[0].vault_id))[need]) return null;
    const t = await db.query<{ id: string; name: string; vault_id: string; vault_name: string }>(
      `SELECT t.id, t.name, t.vault_id, v.name AS vault_name
         FROM review_tables t JOIN vaults v ON v.id = t.vault_id WHERE t.id = $1`,
      [tableId],
    );
    if (!t.rows.length) return null;
    const columns = await db.query<{ id: string; label: string; question: string; kind: string }>(
      "SELECT id, label, question, kind FROM review_columns WHERE table_id = $1 ORDER BY position, created_at",
      [tableId],
    );
    const documents = await db.query<{ id: string; filename: string; status: string; page_count: number; doc_type: string }>(
      "SELECT id, filename, status, page_count, doc_type FROM documents WHERE vault_id = $1 ORDER BY created_at",
      [t.rows[0].vault_id],
    );
    const rows = await db.query<{ document_id: string; status: "verified" | "flagged" }>(
      "SELECT document_id, status FROM review_rows WHERE table_id = $1",
      [tableId],
    );
    const cells = await db.query<{
      column_id: string;
      document_id: string;
      status: string;
      answer: string;
      quote: string;
      page_no: number | null;
      found: boolean;
      note: string;
      stale: boolean;
      manual: boolean;
      ai_answer: string;
      ai_found: boolean;
    }>(
      `SELECT c.column_id, c.document_id, c.status, c.answer, c.quote, c.page_no, c.found, c.note, c.stale, c.manual, c.ai_answer, c.ai_found
         FROM review_cells c JOIN review_columns col ON col.id = c.column_id
        WHERE col.table_id = $1`,
      [tableId],
    );
    return { table: t.rows[0], columns: columns.rows, documents: documents.rows, cells: cells.rows, rows: rows.rows };
  });
}

const BATCH = 24; // cells per request; the browser calls again until none are left
const PARALLEL = 4;

/** Fill empty cells (ready documents x columns). Returns how many are still empty. */
export async function runReviewBatch(orgId: string, userId: string, tableId: string) {
  const data = await getReviewTable(orgId, userId, tableId, "edit");
  if (!data) return null;
  // Cells from an older version of a file are out of date, so they run again.
  const have = new Set(data.cells.filter((c) => !c.stale).map((c) => `${c.column_id}:${c.document_id}`));
  const todo: { column: (typeof data.columns)[number]; doc: (typeof data.documents)[number] }[] = [];
  for (const doc of data.documents) {
    if (doc.status !== "ready") continue;
    for (const column of data.columns) if (!have.has(`${column.id}:${doc.id}`)) todo.push({ column, doc });
  }
  const batch = todo.slice(0, BATCH);

  const pageCache = new Map<string, Promise<string[]>>();
  const pagesFor = (docId: string) => {
    if (!pageCache.has(docId)) pageCache.set(docId, withOrg(orgId, (db) => getDocumentPages(db, docId)));
    return pageCache.get(docId)!;
  };

  let index = 0;
  let aiError: string | null = null;
  async function worker() {
    while (index < batch.length && !aiError) {
      const { column, doc } = batch[index++];
      try {
        const pages = await pagesFor(doc.id);
        const r = await reviewCell(column.question, doc.filename, pages, column.kind);
        await saveCell(orgId, column.id, doc.id, "done", r.answer, r.quote, r.page, r.found, r.note);
      } catch (err) {
        // Stop the batch on AI service errors (bad key, rate limit) instead of filling every cell with errors.
        if (err instanceof AiError) aiError = err.message;
        else await saveCell(orgId, column.id, doc.id, "error", "", "", null, false, "Could not process this cell.");
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  await withOrg(orgId, (db) =>
    audit(db, orgId, userId, "review.ran", data.table.name, { tableId, cells: batch.length }),
  );
  const remaining = aiError ? todo.length : Math.max(0, todo.length - batch.length);
  return { processed: batch.length, remaining, error: aiError };
}

async function saveCell(
  orgId: string,
  columnId: string,
  documentId: string,
  status: "done" | "error",
  answer: string,
  quote: string,
  page: number | null,
  found: boolean,
  note: string,
) {
  await withOrg(orgId, (db) =>
    db.query(
      `INSERT INTO review_cells (org_id, column_id, document_id, status, answer, quote, page_no, found, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (column_id, document_id) DO UPDATE
         SET status = EXCLUDED.status, answer = EXCLUDED.answer, quote = EXCLUDED.quote,
             page_no = EXCLUDED.page_no, found = EXCLUDED.found, note = EXCLUDED.note, stale = false, updated_at = now(),
             manual = false, ai_answer = '', ai_found = false, edited_by = NULL, edited_at = NULL`,
      [orgId, columnId, documentId, status, answer, quote, page, found, note],
    ),
  );
}

/** Job: fill every empty or out-of-date cell, one batch after another. */
export async function runReviewJob(orgId: string, userId: string, tableId: string): Promise<void> {
  const result = await runReviewBatch(orgId, userId, tableId);
  if (!result) return;
  if (result.error) throw new JobError(result.error);
  if (result.remaining > 0 && result.processed > 0) await runReviewJob(orgId, userId, tableId);
}

/** Queue a fill. Only one runs per table at a time. */
export async function startReview(orgId: string, userId: string, tableId: string): Promise<boolean> {
  if (!(await getReviewTable(orgId, userId, tableId, "edit"))) return false;
  await enqueue("review", orgId, { tableId, userId }, { uniqueKey: `review:${tableId}`, maxAttempts: 1 });
  return true;
}

export type ReviewProgress = { running: boolean; remaining: number; error: string | null };

/** Whether a fill is running for this table, and how many cells are still empty. */
export async function reviewProgress(orgId: string, userId: string, tableId: string): Promise<ReviewProgress | null> {
  const data = await getReviewTable(orgId, userId, tableId, "see");
  if (!data) return null;
  const have = new Set(data.cells.filter((c) => !c.stale).map((c) => `${c.column_id}:${c.document_id}`));
  const ready = data.documents.filter((d) => d.status === "ready");
  const remaining = ready.reduce((n, d) => n + data.columns.filter((c) => !have.has(`${c.id}:${d.id}`)).length, 0);
  const job = await latestJob(orgId, "review", "tableId", tableId);
  const running = !!job && (job.status === "queued" || job.status === "running");
  return { running, remaining, error: job?.status === "failed" ? job.error : null };
}

export function toCsv(rows: string[][]): string {
  const esc = (v: string) => {
    // Stop spreadsheet apps from running cell text as a formula.
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return rows.map((r) => r.map(esc).join(",")).join("\r\n");
}
