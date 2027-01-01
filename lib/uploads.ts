import "server-only";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { canEditVault, requireDoc } from "./access";
import { audit } from "./audit";
import { storageProblem } from "./billing";
import { isUuid, withOrg, type Db } from "./db";
import { HttpError } from "./errors";
import { enqueue, JobError } from "./jobs";
import type { MailAttachment } from "./mail";
import { detectType, MAX_FILE_BYTES } from "./parse";
import { deleteFile, getFile, getFileRange, fileSize, presignUpload, putFile, putStream, TooLargeError } from "./storage";
import { ingestBuffer } from "./vaults";
import { finishVersion, saveVersion } from "./versions";
import { readZipEntry, readZipIndex, ZipError, type ZipEntry } from "./zip-index";

// Uploads at deal size. The browser asks for one row per file, sends each file
// straight to storage (a presigned link with cloud storage, or a streamed PUT to the
// app with local disk), then says it is done. A background job reads each file.
// A zip is unpacked by a job into one row per file inside it, keeping its folders.

export { MAX_FILE_BYTES };
export const MAX_ZIP_BYTES = 5_368_709_120; // 5 GB
export const MAX_BATCH_FILES = 5000;
const MAX_ZIP_FILES = 20_000;
/** A zip inside a zip inside a zip... is opened this many levels down. */
export const MAX_ZIP_DEPTH = 5;
const LINK_SECONDS = 3600;
const MAX_PATH = 500;
const MAX_NAME = 255;
const BAD_REQUEST = 400;
const NOT_FOUND = 404;
const CONFLICT = 409;
const UPLOAD_ATTEMPTS = 2;

export type ItemStatus = "waiting" | "uploaded" | "processing" | "ready" | "failed" | "duplicate" | "expanded";
type ItemKind = "file" | "zip" | "attachment";

export type UploadItem = {
  id: string;
  batch_id: string;
  vault_id: string;
  folder_path: string;
  filename: string;
  size_bytes: string;
  kind: ItemKind;
  status: ItemStatus;
  storage_key: string;
  parent_id: string | null;
  parent_document_id: string | null;
  document_id: string | null;
  duplicate_of: string | null;
  error: string | null;
  /** Set when the file is a new version of this document. */
  version_of: string | null;
};

const ITEM_COLUMNS = "id, batch_id, vault_id, folder_path, filename, size_bytes, kind, status, storage_key, parent_id, parent_document_id, document_id, duplicate_of, error, version_of";

export const isZip = (name: string) => name.toLowerCase().endsWith(".zip");
export const uploadKey = (orgId: string, itemId: string) => `org/${orgId}/up/${itemId}`;
const limitFor = (kind: ItemKind) => (kind === "zip" ? MAX_ZIP_BYTES : MAX_FILE_BYTES);

/** "Data room/Leases/a.pdf" -> folder "Data room/Leases". Drops empty, "." and ".." parts. */
export function folderOf(relPath: string): string {
  const parts = relPath.split("\\").join("/").split("/").map((p) => p.trim()).filter((p) => p && p !== "." && p !== "..");
  return parts.slice(0, -1).join("/").slice(0, MAX_PATH);
}

/** Why a file cannot be uploaded, or null if it can. */
export function refuse(name: string, size: number): string | null {
  if (!isZip(name) && !detectType(name)) return "Unsupported file type. Use PDF, DOCX, XLSX, PPTX, TXT, MD, EML, MSG or ZIP.";
  if (size <= 0) return "File is empty.";
  if (isZip(name) && size > MAX_ZIP_BYTES) return "Zip files can be up to 5 GB.";
  if (!isZip(name) && size > MAX_FILE_BYTES) return "Files can be up to 200 MB.";
  return null;
}

export type NewFile = { name: string; size: number; path?: string };
/** index: the file's place in the list the browser sent. */
export type Target = { id: string; filename: string; folder: string; url: string; direct: boolean; index?: number };

/** Rows for a set of files, with where to send each one. Files that cannot be uploaded come back in refused. */
export async function createBatch(orgId: string, userId: string, vaultId: string, folderId: string | null, files: NewFile[]) {
  if (!files.length) throw new HttpError(BAD_REQUEST, "Choose at least one file.");
  if (files.length > MAX_BATCH_FILES) throw new HttpError(BAD_REQUEST, `Upload at most ${MAX_BATCH_FILES} files at a time, or put them in a zip.`);
  const checked = files.map((f, index) => ({ ...f, index, id: randomUUID(), name: path.basename(f.name.split("\\").join("/")).slice(0, MAX_NAME), why: refuse(f.name, f.size) }));
  const ok = checked.filter((f) => !f.why);
  const refused = checked.filter((f) => f.why).map((f) => ({ filename: f.name, error: f.why ?? "" }));
  const full = await storageProblem(orgId, ok.reduce((n, f) => n + f.size, 0));
  if (full) throw new HttpError(BAD_REQUEST, full);
  const rows = await withOrg(orgId, async (db) => {
    const folder = folderId ? await db.query("SELECT 1 FROM folders WHERE id = $1 AND vault_id = $2", [folderId, vaultId]) : null;
    const b = await db.query<{ id: string }>(
      "INSERT INTO upload_batches (org_id, vault_id, folder_id, created_by) VALUES ($1, $2, $3, $4) RETURNING id",
      [orgId, vaultId, folder?.rows.length ? folderId : null, userId],
    );
    const batchId = b.rows[0].id;
    if (ok.length) {
      await db.query(
        `INSERT INTO upload_items (id, org_id, batch_id, vault_id, folder_path, filename, size_bytes, kind, storage_key)
         SELECT f.id, $1, $2, $3, f.folder, f.name, f.size, f.kind, f.key
           FROM unnest($4::uuid[], $5::text[], $6::text[], $7::bigint[], $8::text[], $9::text[]) AS f(id, folder, name, size, kind, key)`,
        [
          orgId,
          batchId,
          vaultId,
          ok.map((f) => f.id),
          ok.map((f) => folderOf(f.path ?? "")),
          ok.map((f) => f.name),
          ok.map((f) => f.size),
          ok.map((f) => (isZip(f.name) ? "zip" : "file")),
          ok.map((f) => uploadKey(orgId, f.id)),
        ],
      );
    }
    await audit(db, orgId, userId, "upload.started", `${ok.length} ${ok.length === 1 ? "file" : "files"}`, { batchId, vaultId, files: ok.length, refused: refused.length });
    return { batchId };
  });
  const targets = await Promise.all(
    ok.map(async (f): Promise<Target> => {
      const link = await presignUpload(uploadKey(orgId, f.id), LINK_SECONDS);
      return { id: f.id, index: f.index, filename: f.name, folder: folderOf(f.path ?? ""), url: link ?? `/api/uploads/items/${f.id}/data`, direct: Boolean(link) };
    }),
  );
  return { batchId: rows.batchId, items: targets, refused };
}

/** Start sending a new version of a file. It goes straight to storage and a background job reads it, like any large file. */
export async function startVersion(orgId: string, userId: string, documentId: string, file: NewFile): Promise<Target> {
  const doc = await withOrg(orgId, async (db) => {
    await requireDoc(db, userId, documentId, "edit");
    return (await db.query<{ vault_id: string; status: string }>("SELECT vault_id, status FROM documents WHERE id = $1", [documentId])).rows[0];
  });
  if (doc.status !== "ready") throw new HttpError(BAD_REQUEST, "Wait for this file to finish processing first.");
  if (isZip(file.name)) throw new HttpError(BAD_REQUEST, "A zip can't be a new version. Please choose the file itself.");
  const b = await createBatch(orgId, userId, doc.vault_id, null, [file]);
  if (!b.items[0]) throw new HttpError(BAD_REQUEST, b.refused[0]?.error ?? "This file cannot be uploaded.");
  await withOrg(orgId, (db) => db.query("UPDATE upload_items SET version_of = $2 WHERE id = $1", [b.items[0].id, documentId]));
  return b.items[0];
}

/** How one upload is going, for the person who started it. */
export async function uploadState(orgId: string, userId: string, itemId: string): Promise<{ status: ItemStatus; error: string | null }> {
  const { status, error } = await ownItem(orgId, userId, itemId);
  return { status, error };
}

async function loadItem(db: Db, itemId: string): Promise<(UploadItem & { created_by: string | null; created_at: Date }) | null> {
  if (!isUuid(itemId)) return null;
  const r = await db.query<UploadItem & { created_by: string | null; created_at: Date }>(
    `SELECT ${ITEM_COLUMNS.split(", ").map((c) => `i.${c}`).join(", ")}, i.created_at, b.created_by FROM upload_items i JOIN upload_batches b ON b.id = i.batch_id WHERE i.id = $1`,
    [itemId],
  );
  return r.rows[0] ?? null;
}

/** An item the user started. Others get 404. */
async function ownItem(orgId: string, userId: string, itemId: string) {
  const item = await withOrg(orgId, async (db) => {
    const it = await loadItem(db, itemId);
    // Edit rights can be taken away while files are still being sent.
    return it && it.created_by === userId && (await canEditVault(db, userId, it.vault_id)) ? it : null;
  });
  if (!item) throw new HttpError(NOT_FOUND, "Upload not found.");
  return item;
}

/** Local disk: take the file's bytes as they arrive. */
export async function receiveData(orgId: string, userId: string, itemId: string, body: ReadableStream<Uint8Array> | null): Promise<void> {
  const item = await ownItem(orgId, userId, itemId);
  if (item.status !== "waiting") throw new HttpError(CONFLICT, "This file was already sent.");
  if (!body) throw new HttpError(BAD_REQUEST, "No file data.");
  try {
    await putStream(item.storage_key, body, limitFor(item.kind));
  } catch (err) {
    if (err instanceof TooLargeError) throw new HttpError(BAD_REQUEST, item.kind === "zip" ? "Zip files can be up to 5 GB." : "Files can be up to 200 MB.");
    throw err;
  }
}

async function queueItem(orgId: string, itemId: string, userId: string): Promise<void> {
  await enqueue("upload-item", orgId, { itemId, userId }, { uniqueKey: `upload-item:${itemId}`, maxAttempts: UPLOAD_ATTEMPTS });
}

/** The browser finished sending a file: check it is there and queue it. */
export async function markSent(orgId: string, userId: string, itemId: string): Promise<void> {
  const item = await ownItem(orgId, userId, itemId);
  if (item.status !== "waiting") return;
  const size = await fileSize(item.storage_key);
  if (size === null) throw new HttpError(CONFLICT, "The file did not arrive. Send it again.");
  const updated = await withOrg(orgId, (db) =>
    db.query("UPDATE upload_items SET status = 'uploaded', size_bytes = $2, updated_at = now() WHERE id = $1 AND status = 'waiting'", [itemId, size]),
  );
  if (updated.rowCount) await queueItem(orgId, itemId, userId);
}

/** Try a failed file again. A file that never arrived gets a new link to send it to. */
export async function retryItem(orgId: string, userId: string, itemId: string): Promise<Target | null> {
  const item = await ownItem(orgId, userId, itemId);
  if (item.status === "waiting") {
    const link = await presignUpload(item.storage_key, LINK_SECONDS);
    return { id: item.id, filename: item.filename, folder: item.folder_path, url: link ?? `/api/uploads/items/${item.id}/data`, direct: Boolean(link) };
  }
  if (item.status !== "failed") throw new HttpError(CONFLICT, "Only failed files can be tried again.");
  if ((await fileSize(item.storage_key)) === null) {
    await withOrg(orgId, (db) => db.query("UPDATE upload_items SET status = 'waiting', error = NULL, updated_at = now() WHERE id = $1", [itemId]));
    return retryItem(orgId, userId, itemId);
  }
  await withOrg(orgId, async (db) => {
    // A file that failed while being read left a failed document behind. Remove it so the retry starts clean.
    if (item.document_id) await db.query("DELETE FROM documents WHERE id = $1 AND status = 'failed'", [item.document_id]);
    await db.query("UPDATE upload_items SET status = 'uploaded', error = NULL, document_id = NULL, updated_at = now() WHERE id = $1", [itemId]);
    await audit(db, orgId, userId, "upload.retried", item.filename, { itemId });
  });
  await queueItem(orgId, itemId, userId);
  return null;
}

export type BatchView = {
  id: string;
  created_at: string;
  counts: Record<ItemStatus, number>;
  total: number;
  items: { id: string; filename: string; folder: string; status: ItemStatus; error: string | null; kind: ItemKind; document_id: string | null; duplicate: string | null; /** Found inside a zip or an email. */ inside: boolean }[];
};

const NO_COUNTS: Record<ItemStatus, number> = { waiting: 0, uploaded: 0, processing: 0, ready: 0, failed: 0, duplicate: 0, expanded: 0 };

/** Recent uploads to a Vault by this user, with each file's state. */
export async function recentBatches(orgId: string, userId: string, vaultId: string, sinceHours: number): Promise<BatchView[]> {
  return withOrg(orgId, async (db) => {
    const batches = await db.query<{ id: string; created_at: string }>(
      "SELECT id, created_at FROM upload_batches WHERE vault_id = $1 AND created_by = $2 AND created_at > now() - ($3 || ' hours')::interval ORDER BY created_at DESC",
      [vaultId, userId, String(sinceHours)],
    );
    if (!batches.rows.length) return [];
    const items = await db.query<BatchView["items"][number] & { batch_id: string }>(
      `SELECT i.batch_id, i.id, i.filename, i.folder_path AS folder, i.status, i.error, i.kind, i.document_id, d.filename AS duplicate, i.parent_id IS NOT NULL AS inside
         FROM upload_items i LEFT JOIN documents d ON d.id = i.duplicate_of
        WHERE i.batch_id = ANY($1::uuid[]) AND i.version_of IS NULL ORDER BY i.created_at, i.filename`,
      [batches.rows.map((b) => b.id)],
    );
    return batches.rows.filter((b) => items.rows.some((i) => i.batch_id === b.id)).map((b) => {
      const mine = items.rows.filter((i) => i.batch_id === b.id).map(({ batch_id: _b, ...rest }) => rest);
      const counts = mine.reduce((acc, i) => ({ ...acc, [i.status]: acc[i.status] + 1 }), { ...NO_COUNTS });
      return { id: b.id, created_at: b.created_at, counts, total: mine.length, items: mine };
    });
  });
}

// ---------------------------------------------------------------------------
// Background jobs
// ---------------------------------------------------------------------------

/** The folder for a path, made if needed. Folders are flat, named by their full path. */
async function folderFor(orgId: string, vaultId: string, userId: string | null, batchFolder: string | null, folderPath: string): Promise<string | null> {
  if (!folderPath) return batchFolder;
  return withOrg(orgId, async (db) => {
    const base = batchFolder ? (await db.query<{ name: string }>("SELECT name FROM folders WHERE id = $1", [batchFolder])).rows[0]?.name : null;
    const name = (base ? `${base}/${folderPath}` : folderPath).slice(0, MAX_PATH);
    // Two jobs can reach the same new folder at once; the lock makes one wait for the other.
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1 || '/' || $2))", [vaultId, name]);
    const found = await db.query<{ id: string }>("SELECT id FROM folders WHERE vault_id = $1 AND name = $2 LIMIT 1", [vaultId, name]);
    if (found.rows[0]) return found.rows[0].id;
    const made = await db.query<{ id: string }>("INSERT INTO folders (org_id, vault_id, name, created_by) VALUES ($1, $2, $3, $4) RETURNING id", [orgId, vaultId, name, userId]);
    return made.rows[0].id;
  });
}

async function setItem(orgId: string, itemId: string, status: ItemStatus, patch: { error?: string | null; document_id?: string | null; duplicate_of?: string | null } = {}) {
  await withOrg(orgId, (db) =>
    db.query("UPDATE upload_items SET status = $2, error = $3, document_id = COALESCE($4, document_id), duplicate_of = $5, updated_at = now() WHERE id = $1", [
      itemId,
      status,
      patch.error ?? null,
      patch.document_id ?? null,
      patch.duplicate_of ?? null,
    ]),
  );
}

/** The id of a parent's nth child. Always the same one, so a job that starts over finds the rows it already made. */
function childId(parentId: string, n: number): string {
  const h = createHash("sha256").update(`${parentId}:${n}`).digest("hex");
  // Shaped like a version 8 uuid (made by the app, from a hash).
  return [h.slice(0, 8), h.slice(8, 12), `8${h.slice(13, 16)}`, `8${h.slice(17, 20)}`, h.slice(20, 32)].join("-");
}

/**
 * Rows for files found inside a zip or attached to an email, in the order given. Rows an earlier
 * run made are kept as they are, with the status they have now.
 */
async function addChildren(
  orgId: string,
  parent: UploadItem,
  children: { filename: string; folder: string; kind: ItemKind; size: number; status: ItemStatus; error: string | null; parentDocumentId: string | null }[],
): Promise<{ id: string; storage_key: string; filename: string; status: ItemStatus }[]> {
  if (!children.length) return [];
  const ids = children.map((_, i) => childId(parent.id, i));
  return withOrg(orgId, async (db) => {
    await db.query(
      `INSERT INTO upload_items (id, org_id, batch_id, vault_id, folder_path, filename, size_bytes, kind, status, error, storage_key, parent_id, parent_document_id)
       SELECT c.id, $1, $2, $3, c.folder, c.name, c.size, c.kind, c.status, c.error, c.key, $4, c.parent_doc
         FROM unnest($5::text[], $6::text[], $7::bigint[], $8::text[], $9::text[], $10::text[], $11::uuid[], $12::uuid[], $13::text[]) AS c(folder, name, size, kind, status, error, parent_doc, id, key)
       ON CONFLICT (id) DO NOTHING`,
      [
        orgId,
        parent.batch_id,
        parent.vault_id,
        parent.id,
        children.map((c) => c.folder),
        children.map((c) => c.filename),
        children.map((c) => c.size),
        children.map((c) => c.kind),
        children.map((c) => c.status),
        children.map((c) => c.error),
        children.map((c) => c.parentDocumentId),
        ids,
        ids.map((id) => uploadKey(orgId, id)),
      ],
    );
    const r = await db.query<{ id: string; storage_key: string; filename: string; status: ItemStatus }>(
      "SELECT id, storage_key, filename, status FROM upload_items WHERE id = ANY($1::uuid[]) ORDER BY array_position($1::uuid[], id)",
      [ids],
    );
    return r.rows;
  });
}

const SKIP_PARTS = ["__MACOSX", ".DS_Store", "Thumbs.db"];
const skipEntry = (name: string) => SKIP_PARTS.some((p) => name.split("/").includes(p)) || path.basename(name).startsWith("._");

/** How many zips a zip sits in, counting itself. */
async function zipDepth(orgId: string, itemId: string): Promise<number> {
  const r = await withOrg(orgId, (db) =>
    db.query<{ n: number }>(
      `WITH RECURSIVE up AS (
         SELECT id, parent_id FROM upload_items WHERE id = $1
         UNION ALL
         SELECT p.id, p.parent_id FROM upload_items p JOIN up ON p.id = up.parent_id WHERE p.kind = 'zip'
       ) SELECT count(*)::int AS n FROM up`,
      [itemId],
    ),
  );
  return r.rows[0].n;
}

/** Job: unpack a zip into one row per file, keeping its folders. Starting over carries on where the last run stopped. */
async function expandZip(orgId: string, userId: string, item: UploadItem): Promise<void> {
  const size = (await fileSize(item.storage_key)) ?? 0;
  if (size > MAX_ZIP_BYTES) throw new JobError("Zip files can be up to 5 GB.");
  if ((await zipDepth(orgId, item.id)) > MAX_ZIP_DEPTH) throw new JobError(`This zip sits more than ${MAX_ZIP_DEPTH} zips deep, so it wasn't opened. Unpack it on your computer, then upload the files.`);
  const read = (start: number, length: number) => getFileRange(item.storage_key, start, length);
  const all = await readZipIndex(read, size).catch((err: unknown) => {
    throw new JobError(err instanceof ZipError ? err.message : "This zip file could not be read.");
  });
  const entries = all.filter((e) => !skipEntry(e.name));
  if (entries.length > MAX_ZIP_FILES) throw new JobError(`A zip can hold up to ${MAX_ZIP_FILES} files.`);
  const unpacked = entries.reduce((n, e) => n + (refuse(e.name, e.size) ? 0 : e.size), 0);
  // An earlier run that stopped halfway already passed this check, and its files count as used by now.
  const started = await withOrg(orgId, (db) => db.query("SELECT 1 FROM upload_items WHERE parent_id = $1 LIMIT 1", [item.id]));
  const full = started.rows.length ? null : await storageProblem(orgId, unpacked);
  if (full) throw new JobError(full);
  const base = item.folder_path ? `${item.folder_path}/` : "";
  const zipFolder = path.basename(item.filename, path.extname(item.filename));
  const rows = await addChildren(
    orgId,
    item,
    entries.map((e) => {
      const why = refuse(e.name, e.size);
      return {
        filename: path.basename(e.name).slice(0, MAX_NAME),
        folder: `${base}${zipFolder}/${folderOf(e.name)}`.split("/").filter(Boolean).join("/"),
        kind: isZip(e.name) ? ("zip" as const) : ("file" as const),
        size: e.size,
        status: why ? ("failed" as const) : ("waiting" as const),
        error: why,
        parentDocumentId: null,
      };
    }),
  );
  await rows.reduce(async (prev, row, i) => {
    await prev;
    // Copied by an earlier run, which may have stopped before it queued the file.
    if (row.status === "uploaded") return queueItem(orgId, row.id, userId);
    if (row.status !== "waiting") return;
    await copyEntry(orgId, userId, row, read, entries[i]);
  }, Promise.resolve());
  await withOrg(orgId, async (db) => {
    await db.query("UPDATE upload_items SET status = 'expanded', updated_at = now() WHERE id = $1", [item.id]);
    await audit(db, orgId, userId, "upload.unzipped", item.filename, { itemId: item.id, files: entries.length });
  });
  await deleteFile(item.storage_key);
}

async function copyEntry(orgId: string, userId: string, row: { id: string; storage_key: string }, read: (s: number, l: number) => Promise<Buffer>, entry: ZipEntry) {
  try {
    const data = await readZipEntry(read, entry, MAX_FILE_BYTES);
    await putFile(row.storage_key, data);
    await withOrg(orgId, (db) => db.query("UPDATE upload_items SET status = 'uploaded', size_bytes = $2, updated_at = now() WHERE id = $1", [row.id, data.length]));
    await queueItem(orgId, row.id, userId);
  } catch (err) {
    await setItem(orgId, row.id, "failed", { error: err instanceof ZipError ? err.message : "This file could not be unpacked." });
  }
}

/** Delete a sent file that isn't needed anymore, unless a document still uses it. */
async function dropSent(orgId: string, key: string): Promise<void> {
  const used = await withOrg(orgId, (db) => db.query("SELECT 1 FROM documents WHERE storage_key = $1 UNION ALL SELECT 1 FROM document_versions WHERE storage_key = $1 LIMIT 1", [key]));
  if (!used.rows.length) await deleteFile(key);
}

/** Job: put a sent file in place as the new version of a document. */
async function readVersion(orgId: string, userId: string, item: UploadItem & { created_at: Date }, documentId: string): Promise<void> {
  const data = await getFile(item.storage_key);
  try {
    // An earlier run may have saved the version and stopped before it could say so.
    if (!(await finishVersion(orgId, userId, documentId, data, item.created_at))) await saveVersion(orgId, userId, documentId, item.filename, data);
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    return setItem(orgId, item.id, "failed", { error: err.message });
  }
  await setItem(orgId, item.id, "ready", { document_id: documentId });
  await dropSent(orgId, item.storage_key);
}

/** Job failed for good: say so on the file, so the person can try it again. */
export async function uploadItemFailed(orgId: string, itemId: string): Promise<void> {
  const error = "Something went wrong on our side while reading this file. Please try it again.";
  await withOrg(orgId, async (db) => {
    const r = await db.query<{ storage_key: string }>("UPDATE upload_items SET status = 'failed', error = $2, updated_at = now() WHERE id = $1 AND status IN ('uploaded', 'processing') RETURNING storage_key", [itemId, error]);
    if (!r.rows[0]) return;
    // The document it was being read into, if that got as far as a row without any text.
    await db.query(
      `WITH d AS (UPDATE documents d SET status = 'failed', error = $3
                   WHERE d.storage_key = $2 AND d.status = 'processing' AND NOT EXISTS (SELECT 1 FROM document_pages p WHERE p.document_id = d.id) RETURNING d.id)
       UPDATE upload_items SET document_id = d.id FROM d WHERE upload_items.id = $1`,
      [itemId, r.rows[0].storage_key, error],
    );
  });
}

/** Job: read one uploaded file into the Vault. */
export async function runUploadItem(orgId: string, itemId: string, userId: string): Promise<void> {
  const item = await withOrg(orgId, (db) => loadItem(db, itemId));
  if (!item || !["uploaded", "processing"].includes(item.status)) return;
  await setItem(orgId, itemId, "processing");
  if (item.kind === "zip") {
    await expandZip(orgId, userId, item).catch(async (err: unknown) => {
      // Any other error is tried again, and uploadItemFailed has the last word.
      if (!(err instanceof JobError)) throw err;
      await setItem(orgId, itemId, "failed", { error: err.message });
    });
    return;
  }
  const size = await fileSize(item.storage_key);
  if (size === null) return setItem(orgId, itemId, "failed", { error: "The file did not arrive. Send it again." });
  if (size > MAX_FILE_BYTES) return setItem(orgId, itemId, "failed", { error: "Files can be up to 200 MB." });
  if (item.version_of) return readVersion(orgId, userId, item, item.version_of);
  const batch = await withOrg(orgId, async (db) => (await db.query<{ folder_id: string | null }>("SELECT folder_id FROM upload_batches WHERE id = $1", [item.batch_id])).rows[0]);
  const folderId = await folderFor(orgId, item.vault_id, userId, batch?.folder_id ?? null, item.folder_path);
  const r = await ingestBuffer({
    orgId,
    userId,
    vaultId: item.vault_id,
    folderId,
    filename: item.filename,
    data: await getFile(item.storage_key),
    storedAt: item.storage_key,
    parentId: item.parent_document_id,
    skipExact: true,
  });
  if (!r.ok && r.duplicateOf) {
    await setItem(orgId, itemId, "duplicate", { duplicate_of: r.duplicateOf.id });
    await dropSent(orgId, item.storage_key);
    return;
  }
  if (!r.ok) return setItem(orgId, itemId, "failed", { error: r.error ?? "Processing failed.", document_id: r.documentId ?? null });
  // Attachments first: once the email is marked ready, a job that starts over leaves it alone.
  if (r.attachments?.length) await addAttachments(orgId, userId, item, r.attachments, r.documentId ?? null);
  await setItem(orgId, itemId, "ready", { document_id: r.documentId ?? null, duplicate_of: r.duplicateOf?.id ?? null });
}

/** One row per file attached to an email, each read by its own job. */
async function addAttachments(orgId: string, userId: string, item: UploadItem, attachments: MailAttachment[], parentDocumentId: string | null): Promise<void> {
  const rows = await addChildren(
    orgId,
    item,
    attachments.map((a) => {
      const why = refuse(a.filename, a.data.length);
      return { filename: a.filename.slice(0, MAX_NAME), folder: item.folder_path, kind: "attachment" as const, size: a.data.length, status: why ? ("failed" as const) : ("uploaded" as const), error: why, parentDocumentId };
    }),
  );
  await rows.reduce(async (prev, row, i) => {
    await prev;
    if (row.status !== "uploaded") return;
    await putFile(row.storage_key, attachments[i].data);
    await queueItem(orgId, row.id, userId);
  }, Promise.resolve());
}
