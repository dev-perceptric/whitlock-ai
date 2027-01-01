import "server-only";
import { notWalledSql, visibleVaultSql } from "./access";
import { isUuid, withOrg } from "./db";

// The History page's list of past threads, with filters like Harvey's:
// words in the title, Vault, matter, date range and how many files the answers cite.

const FEW_MIN = 2;
const FEW_MAX = 5;
const MANY_MIN = 6;

export const FILE_BUCKETS = {
  any: { label: "Any number of files", min: 0, max: null },
  none: { label: "No files", min: 0, max: 0 },
  one: { label: "1 file", min: 1, max: 1 },
  few: { label: "2 to 5 files", min: FEW_MIN, max: FEW_MAX },
  many: { label: "6 or more files", min: MANY_MIN, max: null },
} as const;
export type FileBucket = keyof typeof FILE_BUCKETS;

export type HistoryFilters = { q: string; vault: string; matter: string; from: string; to: string; files: FileBucket };
export type HistoryRow = { id: string; title: string; updated_at: Date; vault_id: string | null; vault: string | null; matter: string | null; messages: number; files: number };

const MAX_Q = 100;
const MAX_ROWS = 200;
// Accepts: a date as YYYY-MM-DD, as in "2026-12-19". Rejects: other forms, as in "12/19/2026".
// https://regex101.com/?regex=%5E%5Cd%7B4%7D-%5Cd%7B2%7D-%5Cd%7B2%7D%24&testString=2026-12-19
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A real day, or "". Date.parse moves February 30 into March, so the day must read back the same. */
const day = (v: unknown) => (typeof v === "string" && DAY.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v) ? v : "");

/** Read filters from the page's search params, dropping anything malformed. */
export function readFilters(sp: Record<string, string | string[] | undefined>): HistoryFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const files = one("files");
  return {
    q: one("q").trim().slice(0, MAX_Q),
    vault: isUuid(one("vault")) ? one("vault") : "",
    matter: isUuid(one("matter")) ? one("matter") : "",
    from: day(one("from")),
    to: day(one("to")),
    files: files in FILE_BUCKETS ? (files as FileBucket) : "any",
  };
}

export const anyFilter = (f: HistoryFilters) => Boolean(f.q || f.vault || f.matter || f.from || f.to || f.files !== "any");

/** The user's own threads that match the filters, newest first. */
export async function listHistory(orgId: string, userId: string, f: HistoryFilters): Promise<HistoryRow[]> {
  const like = `%${f.q.split("\\").join("\\\\").split("%").join("\\%").split("_").join("\\_")}%`;
  const bucket = FILE_BUCKETS[f.files];
  return withOrg(orgId, async (db) => {
    const r = await db.query<HistoryRow>(
      `SELECT * FROM (
         SELECT c.id, c.title, c.updated_at, c.vault_id, v.name AS vault, mt.name AS matter,
                (SELECT count(*)::int FROM messages m WHERE m.chat_id = c.id) AS messages,
                (SELECT count(DISTINCT s->>'documentId')::int
                   FROM messages m, jsonb_array_elements(CASE WHEN jsonb_typeof(m.sources) = 'array' THEN m.sources ELSE '[]'::jsonb END) s
                  WHERE m.chat_id = c.id AND COALESCE(s->>'documentId', '') <> '') AS files
           FROM chats c
           LEFT JOIN vaults v ON v.id = c.vault_id
           LEFT JOIN matters mt ON mt.id = c.matter_id
          WHERE c.user_id = $1 AND c.title ILIKE $2
            AND ($3 = '' OR c.vault_id::text = $3)
            AND ($4 = '' OR c.matter_id::text = $4)
            AND ($5 = '' OR c.updated_at >= $5::date)
            AND ($6 = '' OR c.updated_at < $6::date + 1)
            AND ${notWalledSql("c.matter_id", "$1")}
       ) t
       WHERE t.files >= $7 AND ($8::int IS NULL OR t.files <= $8::int)
       ORDER BY t.updated_at DESC LIMIT ${MAX_ROWS}`,
      [userId, like, f.vault, f.matter, f.from, f.to, bucket.min, bucket.max],
    );
    return r.rows;
  });
}

/** Choices for the Vault and matter filters. */
export async function historyChoices(orgId: string, userId: string) {
  return withOrg(orgId, async (db) => {
    const vaults = await db.query<{ id: string; name: string }>(`SELECT v.id, v.name FROM vaults v WHERE ${visibleVaultSql("v", "$1")} ORDER BY v.name`, [userId]);
    const matters = await db.query<{ id: string; name: string }>(
      `SELECT DISTINCT m.id, m.name FROM matters m JOIN chats c ON c.matter_id = m.id WHERE c.user_id = $1 AND ${notWalledSql("m.id", "$1")} ORDER BY m.name`,
      [userId],
    );
    return { vaults: vaults.rows, matters: matters.rows };
  });
}
