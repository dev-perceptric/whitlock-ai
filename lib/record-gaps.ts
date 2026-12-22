import "server-only";
import type { Db } from "./db";
import { READER, type Fact } from "./facts";
import { findMissing, type Clue, type MissingItem } from "./missing-records";

// Loads what the missing records finder needs, and what people have already decided.

export type Settled = {
  keys: string[];
  label: string;
  status: "not_needed" | "covered";
  reason: string;
  document_id: string | null;
  filename: string | null;
  by: string;
  /** YYYY-MM-DD */
  on: string;
};
export type RecordGaps = { missing: MissingItem[]; settled: Settled[]; files: { id: string; filename: string }[] };
type Scope = { matterId: string; vaultId: string; incidentDate: string | null };

/** What is missing from a case now, and the answers that still apply. */
export async function recordGaps(db: Db, { matterId, vaultId, incidentDate }: Scope, facts: Fact[]): Promise<RecordGaps> {
  const files = await db.query<{ id: string; filename: string; pages: number; read: boolean }>(
    `SELECT d.id, d.filename, (SELECT count(*)::int FROM document_pages p WHERE p.document_id = d.id) AS pages, COALESCE(f.reader >= $2, false) AS read
       FROM documents d LEFT JOIN fact_files f ON f.document_id = d.id WHERE d.vault_id = $1 ORDER BY d.filename`,
    [vaultId, READER],
  );
  const clues = await db.query<Clue>(
    `SELECT c.kind, c.provider, c.people, c.specialty, c.what, c.happened_on::text AS date, c.ended_on::text AS end_date, c.document_id, d.filename, c.page, c.quote
       FROM record_clues c JOIN documents d ON d.id = c.document_id WHERE c.vault_id = $1 ORDER BY d.created_at, d.id, c.page, c.created_at`,
    [vaultId],
  );
  const answers = await db.query<Omit<Settled, "keys"> & { keys: string[] }>(
    `SELECT array_agg(a.key ORDER BY a.key) AS keys, a.label, a.status, a.reason, a.document_id, d.filename, COALESCE(u.name, 'Someone who left') AS by, a.created_at::date::text AS "on"
       FROM record_answers a LEFT JOIN documents d ON d.id = a.document_id LEFT JOIN users u ON u.id = a.created_by
      WHERE a.matter_id = $1 GROUP BY a.label, a.status, a.reason, a.document_id, d.filename, u.name, a.created_at ORDER BY a.created_at DESC`,
    [matterId],
  );
  // Facts from a file that has not been read for clues would look like visits with no owner.
  const read = new Set(files.rows.filter((f) => f.read).map((f) => f.id));
  const input = {
    facts: facts.filter((f) => f.source === "person" || (f.document_id !== null && read.has(f.document_id))),
    clues: clues.rows,
    incidentDate,
    pageCounts: Object.fromEntries(files.rows.map((f) => [f.id, f.pages])),
  };
  const all = new Set(findMissing(input).flatMap((m) => m.keys));
  return {
    missing: findMissing({ ...input, answered: new Set(answers.rows.flatMap((a) => a.keys)) }),
    settled: answers.rows.filter((a) => a.keys.some((k) => all.has(k))),
    files: files.rows.map(({ id, filename }) => ({ id, filename })),
  };
}
