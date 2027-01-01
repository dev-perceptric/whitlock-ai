import "server-only";
import { HttpError } from "./errors";
import { storageProblem } from "./billing";
import { isUuid, withOrg, type Db } from "./db";
import { audit } from "./audit";
import { chunkPages, detectType, extractPages, MAIL_TYPES, MAX_UPLOAD_BYTES, splitTextPages, readMail } from "./parse";
import { contentHash, NEAR_BITS, nearlySame, simhash } from "./dedupe";
import { mailText, type MailAttachment } from "./mail";
import { embed, embeddingsOn, toVector, vectorColumn } from "./embed";
import { putFile, storageKey } from "./storage";
import type { Source } from "./ai";
import { matchSql, searchWords } from "./search-words";
import { guessDocType } from "./doctype";
import { canOcr, scanNote, scannedPages } from "./ocr";
import { enqueue } from "./jobs";
import { readIfTracked } from "./contract-terms";

const MAX_NAME = 255;

export type VaultRow = { id: string; name: string; description: string; created_at: Date; doc_count: number };

export async function getVault(db: Db, vaultId: string) {
  if (!isUuid(vaultId)) return null;
  const rows = await db.query<{ id: string; name: string; description: string; created_at: Date; matter_id: string | null }>(
    "SELECT id, name, description, created_at, matter_id FROM vaults WHERE id = $1",
    [vaultId],
  );
  return rows.rows[0] ?? null;
}

/** Delete a Vault. Its threads stay with their owners, but stop being shared: nobody can be checked against the Vault anymore. */
export async function deleteVault(db: Db, vaultId: string): Promise<void> {
  await db.query("UPDATE chats SET shared = false WHERE vault_id = $1", [vaultId]);
  await db.query("DELETE FROM vaults WHERE id = $1", [vaultId]);
}

export type VaultCounts = { files: number; tables: number; facts: number; dates: number; tracked: boolean };

/** How much is on each tab of a Vault. */
export async function vaultCounts(db: Db, vaultId: string): Promise<VaultCounts> {
  const r = await db.query<VaultCounts>(
    `SELECT (SELECT count(*)::int FROM documents WHERE vault_id = v.id) AS files,
            (SELECT count(*)::int FROM review_tables WHERE vault_id = v.id) AS tables,
            (SELECT count(*)::int FROM facts WHERE vault_id = v.id) AS facts,
            (SELECT count(*)::int FROM contract_terms t JOIN documents d ON d.id = t.document_id WHERE d.vault_id = v.id) AS dates,
            v.tracks_contracts AS tracked
       FROM vaults v WHERE v.id = $1`,
    [vaultId],
  );
  return r.rows[0];
}

export type UploadResult = {
  filename: string;
  ok: boolean;
  error?: string;
  documentId?: string;
  /** Set when the same file is already in the Vault (and nothing was added) or a near copy is. */
  duplicateOf?: { id: string; filename: string; exact: boolean };
  /** Files attached to an email, for the caller to add next to it. */
  attachments?: MailAttachment[];
};

export type IngestInput = {
  orgId: string;
  userId: string;
  vaultId: string;
  folderId?: string | null;
  filename: string;
  data: Buffer;
  /** The file is already in storage under this key (a direct upload). */
  storedAt?: string;
  /** The email this file was attached to. */
  parentId?: string | null;
  /** Skip a file whose exact bytes are already in the Vault. */
  skipExact?: boolean;
};

export const UNSUPPORTED = "Unsupported file type. Use PDF, DOCX, XLSX, PPTX, TXT, MD, EML or MSG.";

type Dupe = { id: string; filename: string; exact: boolean };

const NEAR_CANDIDATES = 10;

/** An earlier file in the Vault with the same bytes or nearly the same text. self: the file being checked. */
export async function findDuplicate(db: Db, vaultId: string, hash: string, sim: bigint | null, text = "", self: string | null = null): Promise<Dupe | null> {
  const exact = await db.query<{ id: string; filename: string }>(
    "SELECT id, filename FROM documents WHERE vault_id = $1 AND content_hash = $2 AND status <> 'failed' AND id IS DISTINCT FROM $3::uuid ORDER BY created_at LIMIT 1",
    [vaultId, hash, self],
  );
  if (exact.rows[0]) return { ...exact.rows[0], exact: true };
  if (sim === null) return null;
  // Close fingerprints first, then compare the words to rule out chance matches.
  const near = await db.query<{ id: string; filename: string; text: string }>(
    `SELECT d.id, d.filename, (SELECT string_agg(p.text, E'\n' ORDER BY p.page_no) FROM document_pages p WHERE p.document_id = d.id) AS text
       FROM documents d
      WHERE d.vault_id = $1 AND d.id IS DISTINCT FROM $5::uuid AND d.simhash IS NOT NULL AND d.status <> 'failed' AND bit_count((d.simhash # $2::bigint)::bit(64)) <= $3
      ORDER BY bit_count((d.simhash # $2::bigint)::bit(64)), d.created_at LIMIT $4`,
    [vaultId, sim.toString(), NEAR_BITS, NEAR_CANDIDATES, self],
  );
  const match = near.rows.find((r) => nearlySame(text, r.text ?? ""));
  return match ? { id: match.id, filename: match.filename, exact: false } : null;
}

/**
 * Save one file to a Vault: store it, read its text, split it into pages and
 * search chunks, and note duplicates. Text extraction runs outside any transaction.
 */
export async function ingestBuffer(input: IngestInput): Promise<UploadResult> {
  const { orgId, userId, vaultId, data } = input;
  const filename = input.filename.slice(0, MAX_NAME) || "untitled";
  const mime = detectType(filename);
  if (!mime) return { filename, ok: false, error: UNSUPPORTED };
  if (data.length === 0) return { filename, ok: false, error: "File is empty." };
  const hash = contentHash(data);
  const full = input.storedAt ? null : await storageProblem(orgId, data.length);
  if (full) return { filename, ok: false, error: full };

  const added = await withOrg(orgId, async (db) => {
    const vault = await getVault(db, vaultId);
    if (!vault) return null;
    // A job that starts over finds the document its earlier run made for this stored file, and carries on with it.
    const mine = input.storedAt
      ? await db.query<{ id: string; duplicate: Dupe | null; done: boolean }>(
          `SELECT d.id, EXISTS (SELECT 1 FROM document_pages p WHERE p.document_id = d.id) AS done,
                  (SELECT json_build_object('id', o.id, 'filename', o.filename, 'exact', o.content_hash = d.content_hash) FROM documents o WHERE o.id = d.duplicate_of) AS duplicate
             FROM documents d WHERE d.storage_key = $1`,
          [input.storedAt],
        )
      : null;
    if (mine?.rows[0]) {
      if (!mine.rows[0].done) await db.query("UPDATE documents SET status = 'processing', error = NULL WHERE id = $1", [mine.rows[0].id]);
      return mine.rows[0];
    }
    if (input.skipExact) {
      // Two copies read at the same moment: the lock makes the second one see the first.
      await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`same:${vaultId}:${hash}`]);
      const same = await findDuplicate(db, vaultId, hash, null);
      if (same) return { same };
    }
    const folder = input.folderId ? await db.query("SELECT 1 FROM folders WHERE id = $1 AND vault_id = $2", [input.folderId, vaultId]) : null;
    const row = await db.query<{ id: string }>(
      `INSERT INTO documents (org_id, vault_id, folder_id, filename, mime_type, size_bytes, storage_key, status, created_by, version_by, content_hash, parent_id)
       VALUES ($1, $2, $3, $4, $5, $6, '', 'processing', $7, $7, $8, $9) RETURNING id`,
      [orgId, vaultId, folder?.rows.length ? input.folderId : null, filename, mime, data.length, userId, hash, input.parentId ?? null],
    );
    const id = row.rows[0].id;
    await db.query("UPDATE documents SET storage_key = $1 WHERE id = $2", [input.storedAt ?? storageKey(orgId, id), id]);
    return { id, done: false, duplicate: null };
  });
  if (!added) return { filename, ok: false, error: "Vault not found." };
  if ("same" in added) return { filename, ok: false, duplicateOf: added.same };
  const documentId = added.id;

  try {
    if (!input.storedAt) await putFile(storageKey(orgId, documentId), data);
    const mail = MAIL_TYPES.includes(mime) ? await readMail(filename, data) : null;
    if (added.done) return { filename, ok: true, documentId, duplicateOf: added.duplicate ?? undefined, attachments: mail?.attachments };
    const read = async () => (mail ? splitTextPages(mailText(mail)) : extractPages(data, mime));
    const raw = await read().catch((err: unknown) => {
      if (err instanceof HttpError) throw err;
      throw new Error(err instanceof Error && mail ? err.message : "Could not read this file. It may be damaged or password-protected.");
    });
    // Postgres text cannot hold NUL characters.
    const pages = raw.map((p) => p.split("\u0000").join(""));
    const charCount = pages.reduce((n, p) => n + p.length, 0);
    const chunks = chunkPages(pages);
    const sim = simhash(pages.join("\n"));

    const dupe = await withOrg(orgId, async (db) => {
      // One file per Vault at a time here, so near copies read together still find each other.
      await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`near:${vaultId}`]);
      const other = await findDuplicate(db, vaultId, hash, sim, pages.join("\n"), documentId);
      // If an earlier run was slow and not gone, it may have saved the same pages.
      await db.query("DELETE FROM document_pages WHERE document_id = $1", [documentId]);
      await db.query("DELETE FROM chunks WHERE document_id = $1", [documentId]);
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
      const scans = scannedPages(mime, pages);
      const ocr = scans.length > 0 && canOcr();
      const note = scanNote(scans, pages.length, ocr);
      await db.query(
        `UPDATE documents SET status = $6, page_count = $2, char_count = $3, error = $4, doc_type = $5, simhash = $7, duplicate_of = $8 WHERE id = $1`,
        [documentId, pages.length, charCount, note, mail ? "Email" : guessDocType(filename, pages[0] ?? ""), ocr ? "processing" : "ready", sim?.toString() ?? null, other?.id ?? null],
      );
      await audit(db, orgId, userId, "document.uploaded", filename, { documentId, vaultId, pages: pages.length, duplicateOf: other?.id ?? null });
      if (ocr) await enqueue("ocr", orgId, { documentId, userId }, { uniqueKey: `ocr:${documentId}` });
      if (!ocr && embeddingsOn()) await enqueue("embed", orgId, { documentId }, { uniqueKey: `embed:${documentId}` });
      if (!ocr) await readIfTracked(db, orgId, documentId);
      return other;
    });
    return { filename, ok: true, documentId, duplicateOf: dupe ?? undefined, attachments: mail?.attachments };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Processing failed.";
    await withOrg(orgId, (db) => db.query("UPDATE documents SET status = 'failed', error = $2 WHERE id = $1", [documentId, message]));
    return { filename, ok: false, error: message, documentId };
  }
}

/** A file sent with the upload form (up to 25 MB). Email attachments are added right after the email. */
export async function ingestFile(orgId: string, userId: string, vaultId: string, file: File, folderId: string | null = null): Promise<UploadResult> {
  const filename = file.name.slice(0, MAX_NAME) || "untitled";
  if (!detectType(filename)) return { filename, ok: false, error: UNSUPPORTED };
  if (file.size > MAX_UPLOAD_BYTES) return { filename, ok: false, error: "File is larger than 25 MB. Use Upload in the Vault for bigger files." };
  const r = await ingestBuffer({ orgId, userId, vaultId, folderId, filename, data: Buffer.from(await file.arrayBuffer()) });
  const parentId = r.documentId;
  if (!r.ok || !parentId || !r.attachments?.length) return r;
  await ingestAttachments({ orgId, userId, vaultId, folderId }, parentId, r.attachments);
  return { ...r, attachments: undefined };
}

/** Add the files attached to an email, and the ones attached to emails among them. What could not be added is noted on the email. */
async function ingestAttachments(to: Pick<IngestInput, "orgId" | "userId" | "vaultId" | "folderId">, parentId: string, attachments: MailAttachment[]): Promise<void> {
  const missed = await attachments.reduce<Promise<string[]>>(async (prev, a) => {
    const before = await prev;
    const r = await ingestBuffer({ ...to, filename: a.filename, data: a.data, parentId });
    if (!r.ok) return [...before, `${a.filename} (${r.error ?? "it could not be read"})`];
    if (r.documentId && r.attachments?.length) await ingestAttachments(to, r.documentId, r.attachments);
    return before;
  }, Promise.resolve([]));
  if (!missed.length) return;
  const note = `${missed.length === 1 ? "An attachment" : `${missed.length} attachments`} could not be added: ${missed.join("; ")}`;
  await withOrg(to.orgId, (db) => db.query("UPDATE documents SET error = $2 WHERE id = $1", [parentId, note]));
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

/** Everything a question may read: a Vault, and single files from elsewhere. `docs` is the placeholder for the file ids. */
export const inReachSql = (vaultCol: string, docCol: string, vault = "$1", docs = "$2") => `(${vaultCol} = ${vault}::uuid OR ${docCol} = ANY(${docs}::uuid[]))`;

/**
 * Find the passages in a Vault (and any attached files) that best match a question.
 * A small set: every chunk. A larger one: Postgres full-text search on the question's words.
 */
export async function findSources(db: Db, vaultId: string | null, question: string, docs: string[] = [], vector?: number[] | null): Promise<Source[]> {
  const size = await db.query<{ total: string }>(
    `SELECT COALESCE(SUM(length(text)), 0) AS total FROM chunks WHERE ${inReachSql("vault_id", "document_id")}`,
    [vaultId, docs],
  );
  type Row = ChunkHit;
  let rows: Row[];
  if (Number(size.rows[0].total) <= WHOLE_VAULT_CHARS) {
    rows = (
      await db.query<Row>(
        `SELECT c.document_id, c.vault_id, d.filename, c.page_no, c.text
           FROM chunks c JOIN documents d ON d.id = c.document_id
          WHERE ${inReachSql("c.vault_id", "c.document_id")} AND d.status = 'ready'
          ORDER BY d.created_at, c.seq`,
        [vaultId, docs],
      )
    ).rows;
  } else {
    rows = await searchChunks(db, vaultId, question, SEARCH_LIMIT, { docs, vector });
  }
  return rows.map((r, i) => ({
    n: i + 1,
    documentId: r.document_id,
    vaultId: r.vault_id,
    filename: r.filename,
    page: r.page_no,
    text: r.text,
  }));
}

export type ChunkHit = { document_id: string; vault_id: string; filename: string; page_no: number; text: string };

/** Narrow a search, or widen it to `docs`: files outside the Vault that also count. folder is a folder name; fileType an extension like "pdf" or a type like "Email"; dates are YYYY-MM-DD (upload date). `vector` is queryVector(query), worked out before the transaction. */
export type SearchFilters = { documentId?: string; folder?: string; fileType?: string; after?: string; before?: string; docs?: string[]; vector?: number[] | null };

const MAX_LIMIT = 50;
/** Reciprocal rank fusion constant: how much lower ranks still count when mixing the two searches. */
const RRF_K = 60;
const WIDER = 2;

const isDate = (v: string | undefined): v is string => Boolean(v) && !Number.isNaN(Date.parse(v ?? ""));

/** SQL for the filters, numbered after the params already used. "@" in each piece is replaced by the param number. */
function filterSql(f: SearchFilters, params: unknown[]): string {
  const add = (sql: string, value: unknown) => {
    params.push(value);
    return sql.split("@").join(`$${params.length}`);
  };
  const ext = f.fileType?.toLowerCase().split(".").join("") ?? "";
  const parts = [
    f.documentId && isUuid(f.documentId) && add("c.document_id = @", f.documentId),
    f.folder && add("d.folder_id IN (SELECT id FROM folders WHERE vault_id = c.vault_id AND lower(name) = lower(@))", f.folder.trim()),
    ext && add("(lower(d.filename) LIKE '%.' || @ OR lower(d.doc_type) = @)", ext),
    isDate(f.after) && add("d.created_at >= @::date", f.after),
    isDate(f.before) && add("d.created_at < @::date + 1", f.before),
  ];
  return parts.filter(Boolean).map((p) => `AND ${p}`).join(" ");
}

async function wordSearch(db: Db, vaultId: string | null, query: string, limit: number, f: SearchFilters): Promise<ChunkHit[]> {
  const words = searchWords(query);
  if (!words.query && !words.pairs.length) return [];
  const match = matchSql(words, "$2", "$5");
  // to_tsquery stems the words and drops stop words.
  const params: unknown[] = [vaultId, words.query, limit, f.docs ?? [], words.pairs];
  const where = filterSql(f, params);
  return (
    await db.query<ChunkHit>(
      `SELECT c.document_id, c.vault_id, d.filename, c.page_no, c.text
         FROM chunks c JOIN documents d ON d.id = c.document_id
        WHERE ${inReachSql("c.vault_id", "c.document_id", "$1", "$4")} AND d.status = 'ready' AND ${match.where} ${where}
        ORDER BY ${match.rank} DESC
        LIMIT $3`,
      params,
    )
  ).rows;
}

/** What a search means, for the meaning search. It calls an outside service, so get it before opening a transaction. */
export async function queryVector(query: string): Promise<number[] | null> {
  if (!embeddingsOn() || !(await vectorColumn())) return null;
  try {
    return (await embed([query], "query"))[0] ?? null;
  } catch {
    return null;
  }
}

async function meaningSearch(db: Db, vaultId: string | null, query: string, limit: number, f: SearchFilters): Promise<ChunkHit[]> {
  const vector = f.vector === undefined ? await queryVector(query) : f.vector;
  if (!vector) return [];
  const params: unknown[] = [vaultId, toVector(vector), limit, f.docs ?? []];
  const where = filterSql(f, params);
  return (
    await db.query<ChunkHit>(
      `SELECT c.document_id, c.vault_id, d.filename, c.page_no, c.text
         FROM chunks c JOIN documents d ON d.id = c.document_id
        WHERE ${inReachSql("c.vault_id", "c.document_id", "$1", "$4")} AND d.status = 'ready' AND c.embedding IS NOT NULL ${where}
        ORDER BY c.embedding <=> $2::vector
        LIMIT $3`,
      params,
    )
  ).rows;
}

/**
 * Search a Vault's passages. Word search always runs; with embeddings on, a meaning
 * search runs too and the two lists are mixed (reciprocal rank fusion).
 */
export async function searchChunks(db: Db, vaultId: string | null, query: string, limit: number, filters: SearchFilters = {}): Promise<ChunkHit[]> {
  const n = Math.max(1, Math.min(limit, MAX_LIMIT));
  const words = await wordSearch(db, vaultId, query, n * WIDER, filters);
  const meaning = await meaningSearch(db, vaultId, query, n * WIDER, filters);
  if (!meaning.length) return words.slice(0, n);
  const key = (h: ChunkHit) => `${h.document_id}:${h.page_no}:${h.text.slice(0, RRF_K)}`;
  const scores = new Map<string, { hit: ChunkHit; score: number }>();
  [words, meaning].forEach((list) =>
    list.forEach((hit, rank) => {
      const k = key(hit);
      scores.set(k, { hit, score: (scores.get(k)?.score ?? 0) + 1 / (RRF_K + rank + 1) });
    }),
  );
  return [...scores.values()].sort((a, b) => b.score - a.score).slice(0, n).map((s) => s.hit);
}
