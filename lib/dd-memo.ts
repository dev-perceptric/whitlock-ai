import "server-only";
import { withOrg } from "./db";
import { audit } from "./audit";
import { getReviewTable, runReviewBatch } from "./review";
import { DOCX_MIME, markdownToDocx, safeFilename } from "./docx";
import { ingestFile } from "./vaults";
import type { Source } from "./ai";

// The due diligence memo: the first built-in plan. It lists a data room Vault,
// builds a review table of key terms, looks for other risks, and writes a memo
// that cites the table and the files. The memo is saved to the Vault as Word.

export const DD_COLUMNS_PREFIX = "Columns:";
const QUOTE_CHARS = 300;
const MAX_ROUNDS = 200;

const KNOWN: Record<string, { question: string; kind: string }> = {
  parties: { question: "Who are the parties to this agreement?", kind: "text" },
  "change of control": { question: "Does a change of control of either party trigger consent, termination or other rights? Summarize.", kind: "text" },
  assignment: { question: "Can either party assign the agreement without consent? Summarize the rule.", kind: "text" },
  termination: { question: "When can either party terminate, and on how much notice?", kind: "text" },
  "governing law": { question: "Which law governs the agreement?", kind: "text" },
  "liability cap": { question: "Is liability capped? If so, at what amount?", kind: "money" },
  exclusivity: { question: "Does the agreement grant exclusivity or restrict either party from dealing with others?", kind: "yes_no" },
};

export const DD_STEPS = [
  { title: "List the data room files", detail: "Count the files and group them by type.", action: "list" as const },
  {
    title: "Build a review table of key terms",
    detail: `${DD_COLUMNS_PREFIX} Parties; Change of control; Assignment; Termination; Governing law; Liability cap; Exclusivity`,
    action: "table" as const,
  },
  {
    title: "Look for risks the table may miss",
    detail: "Search for indemnities, non-competes, most favored nation terms, litigation and unusual payment terms.",
    action: "agent" as const,
  },
  {
    title: "Write the due diligence memo",
    detail: "Executive summary, key findings by topic, red flags and next steps. Cite the table and the files. Save it to the Vault as a Word file.",
    action: "memo" as const,
  },
];

/** The column names in a table step, from "Columns: A; B; C". Without the prefix, the standard columns. */
export function columnsFrom(detail: string): string[] {
  const at = detail.indexOf(DD_COLUMNS_PREFIX);
  const list = at < 0 ? DD_STEPS[1].detail.slice(DD_COLUMNS_PREFIX.length) : detail.slice(at + DD_COLUMNS_PREFIX.length);
  return list
    .split(";")
    .map((c) => c.trim())
    .map((c) => (c.endsWith(".") ? c.slice(0, -1) : c))
    .filter(Boolean);
}

export const columnQuestion = (label: string) =>
  KNOWN[label.toLowerCase()] ?? { question: `What does this document say about ${label.toLowerCase()}? Summarize.`, kind: "text" };

export type TableFacts = { tableId: string; tableName: string; files: number; byColumn: { label: string; found: number; cites: number[] }[]; sources: Source[] };

/** Make the review table, fill every cell, and return each found answer as a numbered source. */
export async function buildDdTable(orgId: string, userId: string, vaultId: string, detail: string, startSources: Source[]): Promise<TableFacts> {
  const labels = columnsFrom(detail);
  const name = `Due diligence review ${new Date().toISOString().slice(0, "yyyy-mm-dd".length)}`;
  const tableId = await withOrg(orgId, async (db) => {
    const t = await db.query<{ id: string }>("INSERT INTO review_tables (org_id, vault_id, name, created_by) VALUES ($1, $2, $3, $4) RETURNING id", [orgId, vaultId, name, userId]);
    // One client runs one query at a time, so add the columns in order.
    await labels.reduce(async (prev, label, i) => {
      await prev;
      const q = columnQuestion(label);
      await db.query("INSERT INTO review_columns (org_id, table_id, label, question, kind, position) VALUES ($1, $2, $3, $4, $5, $6)", [orgId, t.rows[0].id, label, q.question, q.kind, i + 1]);
    }, Promise.resolve());
    await audit(db, orgId, userId, "review.created", name, { tableId: t.rows[0].id, plan: true });
    return t.rows[0].id;
  });
  await fillTable(orgId, userId, tableId, 0);
  const data = await getReviewTable(orgId, userId, tableId);
  if (!data) throw new Error("The review table could not be read.");
  const names = new Map(data.documents.map((d) => [d.id, d.filename]));
  const labelOf = new Map(data.columns.map((c) => [c.id, c.label]));
  const found = data.cells.filter((c) => c.found && c.quote && c.page_no);
  const sources = found.map((c, i) => ({
    n: startSources.length + i + 1,
    documentId: c.document_id,
    vaultId,
    filename: names.get(c.document_id) ?? "File",
    page: c.page_no ?? 1,
    text: `${labelOf.get(c.column_id)}: ${c.answer}\n"${c.quote.slice(0, QUOTE_CHARS)}"`,
    kind: "vault" as const,
  }));
  return {
    tableId,
    tableName: name,
    files: data.documents.filter((d) => d.status === "ready").length,
    byColumn: data.columns.map((col) => {
      const cites = sources.filter((_, i) => found[i].column_id === col.id).map((src) => src.n);
      return { label: col.label, found: cites.length, cites };
    }),
    sources: [...startSources, ...sources],
  };
}

async function fillTable(orgId: string, userId: string, tableId: string, round: number, tried: Set<string> = new Set()): Promise<void> {
  if (round >= MAX_ROUNDS) return;
  const r = await runReviewBatch(orgId, userId, tableId, tried);
  if (!r) return;
  if (r.error) throw new Error(r.error);
  if (r.remaining > 0 && r.processed > 0) await fillTable(orgId, userId, tableId, round + 1, tried);
}

/** Save the memo into the Vault as a Word file, without the citation marks for `known` sources. Returns the new document's id, or null. */
export async function saveMemo(orgId: string, userId: string, vaultId: string, title: string, markdown: string, known: ReadonlySet<number>): Promise<{ id: string; filename: string } | null> {
  const data = await markdownToDocx(markdown, title, known);
  const file = new File([new Uint8Array(data)], safeFilename(title, ".docx"), { type: DOCX_MIME });
  const r = await ingestFile(orgId, userId, vaultId, file);
  return r.ok && r.documentId ? { id: r.documentId, filename: r.filename ?? file.name } : null;
}
