import "server-only";
import { checkStorage } from "./billing";
import { withOrg, withTx, setOrg, type Db } from "./db";
import { audit } from "./audit";
import { requireDoc } from "./access";
import { contentHash, simhash } from "./dedupe";
import { enqueue } from "./jobs";
import { afterReading, canOcr, scanNote, scannedPages } from "./ocr";
import { chunkPages, detectType, extractPages, MAX_FILE_BYTES } from "./parse";
import { getFile, putFile, storageKey } from "./storage";
import { guessDocType } from "./doctype";
import { BAD_REQUEST, CONFLICT, HttpError, notFound } from "./errors";
import { findDuplicate } from "./vaults";

export type VersionInfo = {
  version: number;
  filename: string;
  size_bytes: number;
  page_count: number;
  author: string | null;
  created_at: Date;
  current: boolean;
};

const MAX_FILENAME = 255;
// Postgres text cannot hold NUL characters.
// Accepts: the NUL character, as in "a\u0000b". Rejects: any other character, as in "ab".
// https://regex101.com/?regex=%5Cu0000&flags=g&testString=a%00b
const NUL_RE = /\u0000/g;

/** Where an older version's file is kept: next to the current file, with ".v<number>". */
export function versionKey(orgId: string, documentId: string, version: number): string {
  return `${storageKey(orgId, documentId)}.v${version}`;
}

type CurrentDoc = {
  id: string;
  vault_id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  storage_key: string;
  page_count: number;
  version: number;
  version_by: string | null;
  version_at: Date;
  status: string;
};

async function loadCurrent(db: Db, documentId: string): Promise<CurrentDoc> {
  const r = await db.query<CurrentDoc>(
    `SELECT id, vault_id, filename, mime_type, size_bytes, storage_key, page_count, version, version_by, version_at, status
       FROM documents WHERE id = $1`,
    [documentId],
  );
  if (!r.rows[0]) throw notFound("Document");
  return r.rows[0];
}

async function readPages(data: Buffer, mime: NonNullable<ReturnType<typeof detectType>>): Promise<string[]> {
  try {
    return (await extractPages(data, mime)).map((p) => p.replace(NUL_RE, ""));
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(BAD_REQUEST, "Could not read this file. It may be damaged or password-protected.");
  }
}

/**
 * Upload a new version of a file. The old file and its text move to document_versions,
 * the new text and search chunks replace the old ones, and review table cells for
 * this file are marked out of date.
 */
export async function uploadVersion(orgId: string, userId: string, documentId: string, file: File): Promise<{ version: number }> {
  return saveVersion(orgId, userId, documentId, file.name, Buffer.from(await file.arrayBuffer()));
}

/** The same, for bytes that are already in memory. `expected` is the version they were made from, when that matters. */
export async function saveVersion(orgId: string, userId: string, documentId: string, name: string, data: Buffer, expected?: number): Promise<{ version: number }> {
  const filename = name.slice(0, MAX_FILENAME) || "untitled";
  const mime = detectType(filename);
  if (!mime) throw new HttpError(BAD_REQUEST, "Unsupported file type. Use PDF, DOCX, XLSX, PPTX, TXT or MD.");
  if (data.length > MAX_FILE_BYTES) throw new HttpError(BAD_REQUEST, "Files can be up to 200 MB.");
  if (data.length === 0) throw new HttpError(BAD_REQUEST, "File is empty.");
  await checkStorage(orgId, data.length);

  const current = await withOrg(orgId, async (db) => {
    await requireDoc(db, userId, documentId, "edit");
    return loadCurrent(db, documentId);
  });
  if (expected !== undefined && current.version !== expected) throw new HttpError(CONFLICT, "Someone saved a newer version of this file while you were editing. Copy your edits, then open it again.");
  if (current.status !== "ready") throw new HttpError(BAD_REQUEST, "Wait for this file to finish processing first.");

  const pages = await readPages(data, mime);
  const chunks = chunkPages(pages);
  const charCount = pages.reduce((n, p) => n + p.length, 0);
  const hash = contentHash(data);
  const sim = simhash(pages.join("\n"));
  const oldKey = versionKey(orgId, documentId, current.version);

  // Keep the old file before anything is replaced.
  await putFile(oldKey, await getFile(current.storage_key));

  const next = await withTx(async (db) => {
    await setOrg(db, orgId);
    const again = await loadCurrent(db, documentId);
    if (again.version !== current.version) throw new HttpError(BAD_REQUEST, "Someone else just uploaded a new version. Reload and try again.");
    const oldPages = await db.query<{ text: string }>("SELECT text FROM document_pages WHERE document_id = $1 ORDER BY page_no", [documentId]);
    await db.query(
      `INSERT INTO document_versions (org_id, document_id, version, filename, mime_type, size_bytes, storage_key, page_count, pages, created_by, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        orgId,
        documentId,
        current.version,
        current.filename,
        current.mime_type,
        current.size_bytes,
        oldKey,
        current.page_count,
        JSON.stringify(oldPages.rows.map((p) => p.text)),
        current.version_by,
        current.version_at,
      ],
    );
    await db.query("DELETE FROM document_pages WHERE document_id = $1", [documentId]);
    await db.query("DELETE FROM chunks WHERE document_id = $1", [documentId]);
    await db.query(
      `INSERT INTO document_pages (org_id, document_id, page_no, text)
       SELECT $1, $2, p.page_no, p.text FROM unnest($3::int[], $4::text[]) AS p(page_no, text)`,
      [orgId, documentId, pages.map((_, i) => i + 1), pages],
    );
    if (chunks.length) {
      await db.query(
        `INSERT INTO chunks (org_id, vault_id, document_id, page_no, seq, text)
         SELECT $1, $2, $3, c.page_no, c.seq, c.text FROM unnest($4::int[], $5::int[], $6::text[]) AS c(page_no, seq, text)`,
        [orgId, current.vault_id, documentId, chunks.map((c) => c.page_no), chunks.map((c) => c.seq), chunks.map((c) => c.text)],
      );
    }
    const version = current.version + 1;
    const scans = scannedPages(mime, pages);
    const ocr = scans.length > 0 && canOcr();
    const note = scanNote(scans, pages.length, ocr);
    const copy = await findDuplicate(db, current.vault_id, hash, sim, pages.join("\n"), documentId);
    await db.query(
      `UPDATE documents SET filename = $2, mime_type = $3, size_bytes = $4, page_count = $5, char_count = $6, error = $7,
              doc_type = $8, version = $9, version_by = $10, version_at = now(), status = $11,
              content_hash = $12, simhash = $13, duplicate_of = $14, embedded_at = NULL
        WHERE id = $1`,
      [documentId, filename, mime, data.length, pages.length, charCount, note, guessDocType(filename, pages[0] ?? ""), version, userId, ocr ? "processing" : "ready", hash, sim?.toString() ?? null, copy?.id ?? null],
    );
    await db.query("UPDATE review_cells SET stale = true WHERE document_id = $1", [documentId]);
    await audit(db, orgId, userId, "document.version", filename, { documentId, version });
    return { version, ocr };
  });

  await putInPlace(orgId, userId, { id: documentId, storage_key: current.storage_key, ...next }, data);
  return { version: next.version };
}

/** Replace the current file, once the database has the new version, and start the jobs that read it. */
async function putInPlace(orgId: string, userId: string, doc: { id: string; storage_key: string; version: number; ocr: boolean }, data: Buffer): Promise<void> {
  await putFile(doc.storage_key, data);
  // The scan is read from storage, so its job starts after the new file is there. Each version needs its own key.
  if (doc.ocr) await enqueue("ocr", orgId, { documentId: doc.id, userId }, { uniqueKey: `ocr:${doc.id}:v${doc.version}` });
  else await afterReading(orgId, doc.id, doc.version);
}

/** True when this upload (sent at `since`) is already the current version, because a job stopped right after saving it. Does the last steps again. */
export async function finishVersion(orgId: string, userId: string, documentId: string, data: Buffer, since: Date): Promise<boolean> {
  const r = await withOrg(orgId, (db) =>
    db.query<{ id: string; storage_key: string; version: number; ocr: boolean }>(
      `SELECT id, storage_key, version, status = 'processing' AS ocr FROM documents
        WHERE id = $1 AND version > 1 AND version_by = $2 AND version_at >= $3 AND content_hash = $4`,
      [documentId, userId, since, contentHash(data)],
    ),
  );
  if (!r.rows[0]) return false;
  await putInPlace(orgId, userId, r.rows[0], data);
  return true;
}

/** Every version of a file, newest first. */
export async function listVersions(db: Db, documentId: string): Promise<VersionInfo[]> {
  const cur = await db.query<Omit<VersionInfo, "current">>(
    `SELECT d.version, d.filename, d.size_bytes, d.page_count, u.name AS author, d.version_at AS created_at
       FROM documents d LEFT JOIN users u ON u.id = d.version_by WHERE d.id = $1`,
    [documentId],
  );
  const old = await db.query<Omit<VersionInfo, "current">>(
    `SELECT v.version, v.filename, v.size_bytes, v.page_count, u.name AS author, v.created_at
       FROM document_versions v LEFT JOIN users u ON u.id = v.created_by
      WHERE v.document_id = $1 ORDER BY v.version DESC`,
    [documentId],
  );
  return [...cur.rows.map((r) => ({ ...r, current: true })), ...old.rows.map((r) => ({ ...r, current: false }))];
}

/** The text pages of one version (the current one or an older one), or null if there is no such version. */
export async function versionPages(db: Db, documentId: string, version: number): Promise<string[] | null> {
  const cur = await db.query<{ version: number }>("SELECT version FROM documents WHERE id = $1", [documentId]);
  if (cur.rows[0]?.version === version) {
    const r = await db.query<{ text: string }>("SELECT text FROM document_pages WHERE document_id = $1 ORDER BY page_no", [documentId]);
    return r.rows.map((p) => p.text);
  }
  const r = await db.query<{ pages: string[] }>("SELECT pages FROM document_versions WHERE document_id = $1 AND version = $2", [documentId, version]);
  return r.rows[0]?.pages ?? null;
}
