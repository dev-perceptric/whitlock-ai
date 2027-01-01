import "server-only";
import { outbound } from "./outbound";
import { query, withOrg } from "./db";

// Vector search for Vaults. Each chunk gets an embedding from Voyage AI (the
// legal model by default), stored in chunks.embedding with pgvector. Search then
// mixes meaning (vectors) with exact words (full text). With no VOYAGE_API_KEY,
// or without pgvector in the database, search uses full text only.

const DEFAULT_URL = "https://api.voyageai.com/v1";
const DEFAULT_MODEL = "voyage-law-2";
const BATCH = 64;
const MAX_CHARS = 8000;
const ERROR_CHARS = 200;

const base = () => {
  const url = process.env.VOYAGE_URL || DEFAULT_URL;
  return url.endsWith("/") ? url.slice(0, -1) : url;
};

let hasColumn: boolean | null = null;

/** True when the database can store embeddings (pgvector installed). Checked once. */
export async function vectorColumn(): Promise<boolean> {
  if (hasColumn === null) {
    const r = await query<{ n: number }>("SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name = 'chunks' AND column_name = 'embedding'");
    hasColumn = r[0].n > 0;
  }
  return hasColumn;
}

/** A key is set. The column check happens when the job runs. */
export const embeddingsOn = () => Boolean(process.env.VOYAGE_API_KEY);

export class EmbedError extends Error {}

/** Embeddings for some texts, in order. */
export async function embed(texts: string[], kind: "document" | "query"): Promise<number[][]> {
  const res = await outbound(`${base()}/embeddings`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.VOYAGE_API_KEY ?? ""}` },
    body: JSON.stringify({ input: texts.map((t) => t.slice(0, MAX_CHARS)), model: process.env.VOYAGE_MODEL || DEFAULT_MODEL, input_type: kind }),
  });
  if (!res.ok) throw new EmbedError(`Voyage embeddings failed (${res.status}): ${(await res.text()).slice(0, ERROR_CHARS)}`);
  const body = (await res.json()) as { data: { index: number; embedding: number[] }[] };
  return [...body.data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
}

export const toVector = (v: number[]) => `[${v.join(",")}]`;

/** Job: embed every chunk of one file that has no embedding yet. */
export async function embedDocument(orgId: string, documentId: string): Promise<number> {
  if (!embeddingsOn() || !(await vectorColumn())) return 0;
  const chunks = await withOrg(orgId, async (db) =>
    (await db.query<{ seq: number; text: string }>("SELECT seq, text FROM chunks WHERE document_id = $1 AND embedding IS NULL ORDER BY seq", [documentId])).rows,
  );
  const batches = Array.from({ length: Math.ceil(chunks.length / BATCH) }, (_, i) => chunks.slice(i * BATCH, (i + 1) * BATCH));
  await batches.reduce(async (prev, batch) => {
    await prev;
    const vectors = await embed(batch.map((c) => c.text), "document");
    await withOrg(orgId, (db) =>
      db.query(
        `UPDATE chunks c SET embedding = v.embedding::vector
           FROM unnest($2::int[], $3::text[], $4::text[]) AS v(seq, embedding, text)
          -- The text too: a new version may have replaced the passages in the meantime.
          WHERE c.document_id = $1 AND c.seq = v.seq AND c.text = v.text`,
        [documentId, batch.map((c) => c.seq), vectors.map(toVector), batch.map((c) => c.text)],
      ),
    );
  }, Promise.resolve());
  await withOrg(orgId, (db) => db.query("UPDATE documents SET embedded_at = now() WHERE id = $1", [documentId]));
  return chunks.length;
}
