import "server-only";
import { query, withOrg, type Db } from "./db";
import { simhash } from "./dedupe";
import { DOCX_MIME } from "./docx";
import { embeddingsOn } from "./embed";
import { findInPages } from "./highlight";
import { enqueue } from "./jobs";
import { chunkPages, extractPages } from "./parse";
import { getFile } from "./storage";

// Word files saved before Whitlock could read automatic clause numbers are read again, a few at a time.
// The files and their versions stay as they are. Only the text that search and the AI use changes.

const PER_RUN = 20;
const READER = 2;
/** Files from before, and files that could not be read again. Those get another try when the server next starts. */
const [WAITS, FAILED] = [1, 0];

/** Saved quotes with a page beside them. The pages can move, so each quote is looked up again. */
const QUOTED = [
  { table: "review_cells", page: "page_no", where: "document_id = $1" },
  { table: "facts", page: "page", where: "document_id = $1" },
  { table: "fact_entities", page: "page", where: "document_id = $1" },
  { table: "record_clues", page: "page", where: "document_id = $1" },
  { table: "checklist_items", page: "page", where: "checklist_id IN (SELECT id FROM checklists WHERE document_id = $1)" },
] as const;

async function movePages(db: Db, documentId: string, pages: string[]): Promise<void> {
  for (const { table, page, where } of QUOTED) {
    const rows = await db.query<{ key: string; page: number | null; quote: string }>(`SELECT ctid::text AS key, ${page} AS page, quote FROM ${table} WHERE quote <> '' AND ${where}`, [documentId]);
    const moved = rows.rows.flatMap((r) => {
      const to = findInPages(pages, r.quote, r.page)?.page;
      return to && to !== r.page ? [{ key: r.key, to }] : [];
    });
    if (moved.length) await db.query(`UPDATE ${table} t SET ${page} = m.page FROM unnest($1::text[], $2::int[]) AS m(key, page) WHERE t.ctid = m.key::tid`, [moved.map((m) => m.key), moved.map((m) => m.to)]);
  }
}

const clean = (pages: string[]) => pages.map((p) => p.split("\u0000").join(""));
const readKey = async (key: string) => clean(await extractPages(await getFile(key), DOCX_MIME));

async function rereadOne(orgId: string, d: { id: string; vault_id: string; storage_key: string; version: number }): Promise<void> {
  const pages = await readKey(d.storage_key);
  const old = await withOrg(orgId, (db) => db.query<{ version: number; storage_key: string }>("SELECT version, storage_key FROM document_versions WHERE document_id = $1 AND mime_type = $2", [d.id, DOCX_MIME]));
  // Older versions too, or comparing two versions would show every clause number as a change.
  const olds = await Promise.all(old.rows.map(async (v) => ({ version: v.version, pages: await readKey(v.storage_key).catch(() => null) })));
  const chunks = chunkPages(pages);
  const done = await withOrg(orgId, async (db) => {
    const now = await db.query<{ version: number }>("SELECT version FROM documents WHERE id = $1 AND status = 'ready' FOR UPDATE", [d.id]);
    if (now.rows[0]?.version !== d.version) return false; // A new version came in. The next run reads that one.
    await db.query("DELETE FROM document_pages WHERE document_id = $1", [d.id]);
    await db.query("DELETE FROM chunks WHERE document_id = $1", [d.id]);
    await db.query("INSERT INTO document_pages (org_id, document_id, page_no, text) SELECT $1, $2, p.n, p.text FROM unnest($3::int[], $4::text[]) AS p(n, text)", [orgId, d.id, pages.map((_, i) => i + 1), pages]);
    if (chunks.length)
      await db.query("INSERT INTO chunks (org_id, vault_id, document_id, page_no, seq, text) SELECT $1, $2, $3, c.page_no, c.seq, c.text FROM unnest($4::int[], $5::int[], $6::text[]) AS c(page_no, seq, text)", [orgId, d.vault_id, d.id, chunks.map((c) => c.page_no), chunks.map((c) => c.seq), chunks.map((c) => c.text)]);
    for (const v of olds) if (v.pages) await db.query("UPDATE document_versions SET pages = $3, page_count = $4 WHERE document_id = $1 AND version = $2", [d.id, v.version, JSON.stringify(v.pages), v.pages.length]);
    await movePages(db, d.id, pages);
    await db.query("UPDATE documents SET page_count = $2, char_count = $3, simhash = $4, embedded_at = NULL, read_with = $5 WHERE id = $1", [d.id, pages.length, pages.reduce((n, p) => n + p.length, 0), simhash(pages.join("\n"))?.toString() ?? null, READER]);
    return true;
  });
  if (done && embeddingsOn()) await enqueue("embed", orgId, { documentId: d.id }, { uniqueKey: `embed:${d.id}:r${READER}` });
}

const WAITING = "FROM documents WHERE read_with = $1 AND mime_type = $2 AND status = 'ready'";

/** Read some of a firm's older Word files again. Returns how many are left. */
export async function rereadWord(orgId: string): Promise<number> {
  const docs = await withOrg(orgId, (db) => db.query<{ id: string; vault_id: string; storage_key: string; version: number }>(`SELECT id, vault_id, storage_key, version ${WAITING} ORDER BY created_at LIMIT ${PER_RUN}`, [WAITS, DOCX_MIME]));
  for (const d of docs.rows) {
    try {
      await rereadOne(orgId, d);
    } catch (err) {
      // The text from before is still good to use, so a file that can't be read again keeps it.
      console.error(`reread ${d.id}`, err);
      await withOrg(orgId, (db) => db.query("UPDATE documents SET read_with = $2 WHERE id = $1", [d.id, FAILED])).catch(() => undefined);
    }
  }
  const left = await withOrg(orgId, (db) => db.query<{ n: number }>(`SELECT count(*)::int AS n ${WAITING}`, [WAITS, DOCX_MIME]));
  return left.rows[0].n;
}

/** Read all of a firm's older Word files again. Stops when a pass gets no further. */
export async function rereadFirm(orgId: string): Promise<void> {
  let left = Number.POSITIVE_INFINITY;
  for (let now = await rereadWord(orgId); now > 0 && now < left; now = await rereadWord(orgId)) left = now;
}

/** Start with every firm that has older Word files. */
export async function rereadAll(): Promise<void> {
  const orgs = await query<{ id: string }>("SELECT id FROM organizations");
  for (const { id } of orgs) {
    const waiting = await withOrg(id, async (db) => {
      await db.query("UPDATE documents SET read_with = $1 WHERE read_with = $2", [WAITS, FAILED]);
      return (await db.query(`SELECT 1 ${WAITING} LIMIT 1`, [WAITS, DOCX_MIME])).rows.length > 0;
    });
    if (waiting) await enqueue("reread-word", id, {}, { uniqueKey: `reread-word:${id}` });
  }
}
