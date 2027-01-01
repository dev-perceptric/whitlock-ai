import "server-only";
import { isUuid, withOrg } from "./db";
import { audit } from "./audit";
import { reviewCell, AiError, NoAnswerError } from "./ai";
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
    const columns = await db.query<{ id: string; label: string; question: string; kind: string; options: string[] }>(
      "SELECT id, label, question, kind, options FROM review_columns WHERE table_id = $1 ORDER BY position, created_at",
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
      /** When the cell was last edited by hand, exact to the microsecond, or empty. A rerun sends it back so it never replaces a newer edit. */
      edited_mark: string;
    }>(
      `SELECT c.column_id, c.document_id, c.status, c.answer, c.quote, c.page_no, c.found, c.note, c.stale, c.manual, c.ai_answer, c.ai_found,
              COALESCE(c.edited_at::text, '') AS edited_mark
         FROM review_cells c JOIN review_columns col ON col.id = c.column_id
        WHERE col.table_id = $1`,
      [tableId],
    );
    return { table: t.rows[0], columns: columns.rows, documents: documents.rows, cells: cells.rows, rows: rows.rows };
  });
}

const BATCH = 24; // cells per request; the browser calls again until none are left
const PARALLEL = 4;

type TableData = NonNullable<Awaited<ReturnType<typeof getReviewTable>>>;
type Todo = { column: TableData["columns"][number]; doc: TableData["documents"][number] };
const cellKey = (columnId: string, documentId: string) => `${columnId}:${documentId}`;

/** Cells to fill: empty, failed, or from an older version of the file. Answers a lawyer typed are never refilled. */
function cellsToFill(data: TableData): Todo[] {
  const have = new Set(data.cells.filter((c) => c.manual || (!c.stale && c.status !== "error")).map((c) => cellKey(c.column_id, c.document_id)));
  return data.documents
    .filter((doc) => doc.status === "ready")
    .flatMap((doc) => data.columns.filter((column) => !have.has(cellKey(column.id, doc.id))).map((column) => ({ column, doc })));
}

/** Fill the next batch of cells. `tried` holds cells this run already did, so a cell that keeps failing is not read again and again. */
export async function runReviewBatch(orgId: string, userId: string, tableId: string, tried: Set<string> = new Set()) {
  const data = await getReviewTable(orgId, userId, tableId, "edit");
  if (!data) return null;
  const todo = cellsToFill(data).filter((t) => !tried.has(cellKey(t.column.id, t.doc.id)));
  const batch = todo.slice(0, BATCH);
  batch.forEach((t) => tried.add(cellKey(t.column.id, t.doc.id)));

  const pageCache = new Map<string, Promise<ReadyFile | null>>();
  const fileFor = (docId: string) => {
    const cached = pageCache.get(docId) ?? readyFile(orgId, docId);
    pageCache.set(docId, cached);
    return cached;
  };

  // A file's first question is answered before its others start, so they can reuse the cached file.
  const firstRead = new Map<string, Promise<unknown>>();
  const ask = async ({ column, doc }: Todo, file: ReadyFile) => {
    const first = firstRead.get(doc.id);
    await first;
    const reuse = batch.filter((t) => t.doc.id === doc.id).length > 1;
    const answer = reviewCell(column.question, doc.filename, file.pages, column.kind, column.options, reuse);
    if (!first) firstRead.set(doc.id, answer.catch(() => null));
    return answer;
  };

  let index = 0;
  let aiError: string | null = null;
  let changed = 0;
  /** Save an answer. When its question or file changed while the AI was reading, the cell goes back in line. */
  const save = async ({ column, doc }: Todo, file: ReadyFile, answer: CellAnswer) => {
    if (await saveCell(orgId, column, { id: doc.id, version: file.version }, answer)) return;
    tried.delete(cellKey(column.id, doc.id));
    changed++;
  };
  async function worker() {
    while (index < batch.length && !aiError) {
      const todo = batch[index++];
      const file = await fileFor(todo.doc.id);
      // Deleted, or replaced with a version that is not read yet.
      if (!file) continue;
      try {
        await save(todo, file, { status: "done", ...(await ask(todo, file)) });
      } catch (err) {
        // Stop the batch on AI service errors (bad key, rate limit) instead of filling every cell with errors.
        // A question the AI could not answer only marks its own cell.
        if (err instanceof AiError && !(err instanceof NoAnswerError)) aiError = err.message;
        else await save(todo, file, err instanceof NoAnswerError ? { ...FAILED_CELL, note: `${err.message} Fill the table again to retry this cell.` } : FAILED_CELL);
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  await withOrg(orgId, (db) =>
    audit(db, orgId, userId, "review.ran", data.table.name, { tableId, cells: batch.length }),
  );
  const remaining = aiError ? todo.length : Math.max(0, todo.length - batch.length) + changed;
  return { processed: batch.length, remaining, error: aiError };
}

type CellAnswer = { status: "done" | "error"; answer: string; quote: string; page: number | null; found: boolean; note: string };
const FAILED_CELL: CellAnswer = { status: "error", answer: "", quote: "", page: null, found: false, note: "Could not process this cell. Fill the table again to retry it." };

/** The column as the AI was asked it. */
type AskedColumn = { id: string; question: string; kind: string; options: string[] };
type ReadyFile = { version: number; pages: string[] };

/** A ready file's text and the version it is from, or null. The version is read first, so an upload in between makes it look older, never newer. */
async function readyFile(orgId: string, documentId: string): Promise<ReadyFile | null> {
  return withOrg(orgId, async (db) => {
    const d = (await db.query<{ version: number }>("SELECT version FROM documents WHERE id = $1 AND status = 'ready'", [documentId])).rows[0];
    return d ? { version: d.version, pages: await getDocumentPages(db, documentId) } : null;
  });
}

/**
 * Save the AI's answer. False, with nothing saved, when the column's question or the file's
 * version is no longer the one the AI read, or either was deleted. An answer a lawyer typed is kept, even one typed while the AI was reading.
 * `replaces` is the edit a person chose to rerun over (its edited_mark); a newer edit is still kept.
 */
export async function saveCell(orgId: string, column: AskedColumn, doc: { id: string; version: number }, a: CellAnswer, replaces = ""): Promise<boolean> {
  return withOrg(orgId, async (db) => {
    // The locks make a change to the question or file wait until this answer is in, so it is then marked out of date.
    const same = await db.query(
      `SELECT 1 FROM review_columns c, documents d
        WHERE c.id = $1 AND c.question = $2 AND c.kind = $3 AND c.options = $4 AND d.id = $5 AND d.version = $6 AND d.status = 'ready'
        FOR SHARE`,
      [column.id, column.question, column.kind, column.options, doc.id, doc.version],
    );
    if (!same.rows.length) return false;
    await db.query(
      `INSERT INTO review_cells (org_id, column_id, document_id, status, answer, quote, page_no, found, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (column_id, document_id) DO UPDATE
         SET status = EXCLUDED.status, answer = EXCLUDED.answer, quote = EXCLUDED.quote,
             page_no = EXCLUDED.page_no, found = EXCLUDED.found, note = EXCLUDED.note, stale = false, updated_at = now(),
             manual = false, ai_answer = '', ai_found = false, edited_by = NULL, edited_at = NULL
       WHERE NOT review_cells.manual OR review_cells.edited_at::text = $10`,
      [orgId, column.id, doc.id, a.status, a.answer, a.quote, a.page, a.found, a.note, replaces],
    );
    return true;
  });
}

/** Job: fill every empty, failed or out-of-date cell, one batch after another. */
export async function runReviewJob(orgId: string, userId: string, tableId: string, tried: Set<string> = new Set()): Promise<void> {
  const result = await runReviewBatch(orgId, userId, tableId, tried);
  if (!result) return;
  if (result.error) throw new JobError(result.error);
  if (result.remaining > 0 && result.processed > 0) await runReviewJob(orgId, userId, tableId, tried);
}

export type CellRef = { columnId: string; documentId: string; edited: string };

/** The column and ready file a rerun is about, or null. */
async function rerunTarget(orgId: string, userId: string, tableId: string, ref: CellRef) {
  const data = await getReviewTable(orgId, userId, tableId, "edit");
  const column = data?.columns.find((c) => c.id === ref.columnId);
  const doc = data?.documents.find((d) => d.id === ref.documentId && d.status === "ready");
  return data && column && doc ? { table: data.table, column, doc } : null;
}

/** Job: read one file again for one column. The old answer stays until the new one is ready. */
export async function rerunCell(orgId: string, userId: string, tableId: string, ref: CellRef): Promise<void> {
  const target = await rerunTarget(orgId, userId, tableId, ref);
  if (!target) return;
  const { column, doc, table } = target;
  const file = await readyFile(orgId, doc.id);
  if (!file) return;
  let saved = false;
  try {
    const r = await reviewCell(column.question, doc.filename, file.pages, column.kind, column.options);
    saved = await saveCell(orgId, column, { id: doc.id, version: file.version }, { status: "done", ...r }, ref.edited);
  } catch (err) {
    if (err instanceof AiError) throw new JobError(err.message);
    throw err;
  }
  // The question or the file changed while the AI was reading, so read it again.
  if (!saved) return rerunCell(orgId, userId, tableId, ref);
  await withOrg(orgId, (db) => audit(db, orgId, userId, "review.cell_rerun", table.name, { tableId, columnId: column.id, documentId: doc.id }));
}

/** Queue a rerun of one cell. False when the person may not edit the table or the cell is not there. */
export async function startRerun(orgId: string, userId: string, tableId: string, ref: CellRef): Promise<boolean> {
  if (!(await rerunTarget(orgId, userId, tableId, ref))) return false;
  await enqueue("review", orgId, { tableId, userId, cell: ref }, { uniqueKey: `review:${tableId}:${ref.columnId}:${ref.documentId}`, maxAttempts: 1 });
  return true;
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
  const remaining = cellsToFill(data).length;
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
