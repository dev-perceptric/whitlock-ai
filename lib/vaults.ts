import "server-only";
import { storageProblem } from "./billing";
import { isUuid, withOrg, type Db } from "./db";
import { audit } from "./audit";
import { chunkPages, detectType, extractPages, MAX_UPLOAD_BYTES } from "./parse";
import { putFile, storageKey } from "./storage";
import type { Source } from "./ai";
import { guessDocType } from "./doctype";
import { canOcr, needsOcr } from "./ocr";
import { enqueue } from "./jobs";

export type VaultRow = { id: string; name: string; description: string; created_at: Date; doc_count: number };

export async function getVault(db: Db, vaultId: string) {
  if (!isUuid(vaultId)) return null;
  const rows = await db.query<{ id: string; name: string; description: string; created_at: Date; matter_id: string | null }>(
    "SELECT id, name, description, created_at, matter_id FROM vaults WHERE id = $1",
    [vaultId],
  );
  return rows.rows[0] ?? null;
}

export type UploadResult = { filename: string; ok: boolean; error?: string; documentId?: string };

/**
 * Save one uploaded file to a Vault: store the file, read its text, split it
 * into pages and search chunks. Text extraction runs outside any transaction.
 */
export async function ingestFile(
  orgId: string,
  userId: string,
  vaultId: string,
  file: File,
  folderId: string | null = null,
): Promise<UploadResult> {
  const filename = file.name.slice(0, 255) || "untitled";
  const mime = detectType(filename);
  if (!mime) return { filename, ok: false, error: "Unsupported file type. Use PDF, DOCX, TXT, or MD." };
  if (file.size > MAX_UPLOAD_BYTES) return { filename, ok: false, error: "File is larger than 25 MB." };
  if (file.size === 0) return { filename, ok: false, error: "File is empty." };
  const full = await storageProblem(orgId, file.size);
  if (full) return { filename, ok: false, error: full };

  const data = Buffer.from(await file.arrayBuffer());

  const documentId = await withOrg(orgId, async (db) => {
    const vault = await getVault(db, vaultId);
    if (!vault) return null;
    if (folderId) {
      const f = await db.query("SELECT 1 FROM folders WHERE id = $1 AND vault_id = $2", [folderId, vaultId]);
      if (!f.rows.length) folderId = null;
    }
    const row = await db.query<{ id: string }>(
      `INSERT INTO documents (org_id, vault_id, folder_id, filename, mime_type, size_bytes, storage_key, status, created_by, version_by)
       VALUES ($1, $2, $3, $4, $5, $6, '', 'processing', $7, $7) RETURNING id`,
      [orgId, vaultId, folderId, filename, mime, data.length, userId],
    );
    const id = row.rows[0].id;
    await db.query("UPDATE documents SET storage_key = $1 WHERE id = $2", [storageKey(orgId, id), id]);
    return id;
  });
  if (!documentId) return { filename, ok: false, error: "Vault not found." };

  try {
    await putFile(storageKey(orgId, documentId), data);
    let pages: string[];
    try {
      pages = await extractPages(data, mime);
    } catch {
      throw new Error("Could not read this file. It may be damaged or password-protected.");
    }
    // Postgres text cannot hold NUL characters.
    pages = pages.map((p) => p.replace(/\u0000/g, ""));
    const charCount = pages.reduce((n, p) => n + p.length, 0);
    const chunks = chunkPages(pages);

    await withOrg(orgId, async (db) => {
      await db.query(
        `INSERT INTO document_pages (org_id, document_id, page_no, text)
         SELECT $1, $2, p.page_no, p.text
           FROM unnest($3::int[], $4::text[]) AS p(page_no, text)`,
        [orgId, documentId, pages.map((_, i) => i + 1), pages],
      );
      if (chunks.length) {
        await db.query(
          `INSERT INTO chunks (org_id, vault_id, document_id, page_no, seq, text)
           SELECT $1, $2, $3, c.page_no, c.seq, c.text
             FROM unnest($4::int[], $5::int[], $6::text[]) AS c(page_no, seq, text)`,
          [orgId, vaultId, documentId, chunks.map((c) => c.page_no), chunks.map((c) => c.seq), chunks.map((c) => c.text)],
        );
      }
      const scanned = needsOcr(mime, pages);
      const ocr = scanned && canOcr();
      const notes = [
        ocr && "Scanned file: reading the page images (OCR). This can take a few minutes.",
        scanned && !ocr && "No text found. Scanned pages need OCR, which needs an Anthropic API key.",
      ];
      const note = notes.find(Boolean) || null;
      await db.query(
        "UPDATE documents SET status = $6, page_count = $2, char_count = $3, error = $4, doc_type = $5 WHERE id = $1",
        [documentId, pages.length, charCount, note, guessDocType(filename, pages[0] ?? ""), ocr ? "processing" : "ready"],
      );
      await audit(db, orgId, userId, "document.uploaded", filename, { documentId, vaultId, pages: pages.length });
      if (ocr) await enqueue("ocr", orgId, { documentId, userId }, { uniqueKey: `ocr:${documentId}` });
    });
    return { filename, ok: true, documentId };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Processing failed.";
    await withOrg(orgId, (db) =>
      db.query("UPDATE documents SET status = 'failed', error = $2 WHERE id = $1", [documentId, message]),
    );
    return { filename, ok: false, error: message, documentId };
  }
}

export async function getDocumentPages(db: Db, documentId: string): Promise<string[]> {
  const rows = await db.query<{ text: string }>(
    "SELECT text FROM document_pages WHERE document_id = $1 ORDER BY page_no",
    [documentId],
  );
  return rows.rows.map((r) => r.text);
}

// If a whole Vault is this small, send all of it to the AI instead of searching.
export const WHOLE_VAULT_CHARS = 120_000;
const SEARCH_LIMIT = 12;

/**
 * Find the passages in a Vault that best match a question.
 * Small Vaults: every chunk. Larger Vaults: Postgres full-text search on the question's words.
 */
export async function findSources(db: Db, vaultId: string, question: string): Promise<Source[]> {
  const size = await db.query<{ total: string }>(
    "SELECT COALESCE(SUM(length(text)), 0) AS total FROM chunks WHERE vault_id = $1",
    [vaultId],
  );
  type Row = { document_id: string; filename: string; page_no: number; text: string };
  let rows: Row[];
  if (Number(size.rows[0].total) <= WHOLE_VAULT_CHARS) {
    rows = (
      await db.query<Row>(
        `SELECT c.document_id, d.filename, c.page_no, c.text
           FROM chunks c JOIN documents d ON d.id = c.document_id
          WHERE c.vault_id = $1 AND d.status = 'ready'
          ORDER BY d.created_at, c.seq`,
        [vaultId],
      )
    ).rows;
  } else {
    rows = await searchChunks(db, vaultId, question, SEARCH_LIMIT);
  }
  return rows.map((r, i) => ({
    n: i + 1,
    documentId: r.document_id,
    vaultId,
    filename: r.filename,
    page: r.page_no,
    text: r.text,
  }));
}

export type ChunkHit = { document_id: string; filename: string; page_no: number; text: string };

/** Full-text search over a Vault's chunks. The query's words are OR'd and ranked. */
export async function searchChunks(db: Db, vaultId: string, query: string, limit: number, documentId?: string): Promise<ChunkHit[]> {
  const words = Array.from(new Set(query.toLowerCase().match(/[a-z0-9]{2,}/g) ?? [])).slice(0, 30);
  if (!words.length) return [];
  // to_tsquery stems the words and drops stop words.
  const tsquery = words.join(" | ");
  const params: unknown[] = [vaultId, tsquery, Math.max(1, Math.min(limit, 50))];
  let docFilter = "";
  if (documentId) {
    params.push(documentId);
    docFilter = "AND c.document_id = $4";
  }
  return (
    await db.query<ChunkHit>(
      `SELECT c.document_id, d.filename, c.page_no, c.text
         FROM chunks c JOIN documents d ON d.id = c.document_id,
              to_tsquery('english', $2) q
        WHERE c.vault_id = $1 AND d.status = 'ready' AND c.tsv @@ q ${docFilter}
        ORDER BY ts_rank_cd(c.tsv, q) DESC
        LIMIT $3`,
      params,
    )
  ).rows;
}
