import "server-only";
import { requireTable } from "./access";
import { isUuid, type Db } from "./db";
import { audit } from "./audit";
import { BAD_REQUEST, HttpError, notFound, str } from "./errors";
import { KINDS, type ColumnKind, type PresetColumn } from "./presets";

// Adding and changing the columns of a review table.

const LABEL_MAX = 60;
const QUESTION_MAX = 1000;
const OPTION_MAX = 40;
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 20;

/** Trimmed choices with blanks and repeats taken out. Repeats are matched without case. */
function optionList(value: unknown): string[] {
  const list = Array.isArray(value) ? value.filter((o): o is string => typeof o === "string").map((o) => o.trim()).filter(Boolean) : [];
  return list.filter((o, i) => list.findIndex((x) => x.toLowerCase() === o.toLowerCase()) === i);
}

/** Checks a column's name, question, answer format and choices. A playbook's own questions can be longer than one a person types. */
export function columnInput(value: unknown, questionMax = QUESTION_MAX): PresetColumn & { options: string[] } {
  const c = (value ?? {}) as Record<string, unknown>;
  const kind = typeof c.kind === "string" && (KINDS as readonly string[]).includes(c.kind) ? (c.kind as ColumnKind) : "text";
  const options = kind === "tag" ? optionList(c.options) : [];
  if (kind === "tag" && options.length < MIN_OPTIONS) throw new HttpError(BAD_REQUEST, "Add at least two choices to pick from.");
  if (options.length > MAX_OPTIONS) throw new HttpError(BAD_REQUEST, `Keep it to ${MAX_OPTIONS} choices or fewer.`);
  if (options.some((o) => o.length > OPTION_MAX)) throw new HttpError(BAD_REQUEST, `Keep each choice under ${OPTION_MAX} characters.`);
  return { label: str(c.label, "Column name", LABEL_MAX), question: str(c.question, "Question", questionMax), kind, options };
}

/** Add columns after position `from`, in order. Returns their ids. */
export async function addColumns(db: Db, orgId: string, tableId: string, columns: PresetColumn[], from: number): Promise<string[]> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO review_columns (org_id, table_id, label, question, kind, options, position)
     SELECT $1, $2, c.label, c.question, c.kind, COALESCE(ARRAY(SELECT jsonb_array_elements_text(c.options)), '{}'), $4 + c.n
       FROM ROWS FROM (jsonb_to_recordset($3::jsonb) AS (label text, question text, kind text, options jsonb)) WITH ORDINALITY AS c(label, question, kind, options, n)
      ORDER BY c.n RETURNING id`,
    [orgId, tableId, JSON.stringify(columns.map((c) => ({ ...c, options: c.options ?? [] }))), from],
  );
  return r.rows.map((x) => x.id);
}

export type ColumnRow = { id: string; table_id: string; label: string; question: string; kind: string; options: string[] };

export async function requireColumn(db: Db, userId: string, columnId: string): Promise<ColumnRow> {
  if (!isUuid(columnId)) throw notFound("Column");
  const c = (await db.query<ColumnRow>("SELECT id, table_id, label, question, kind, options FROM review_columns WHERE id = $1", [columnId])).rows[0];
  if (!c) throw notFound("Column");
  await requireTable(db, userId, c.table_id, "edit");
  return c;
}

/**
 * Change a column. Its answers stay; when the question, format or choices change they are
 * marked out of date, so the next fill reads the files again.
 */
export async function updateColumn(db: Db, orgId: string, userId: string, columnId: string, body: unknown): Promise<{ stale: boolean }> {
  const old = await requireColumn(db, userId, columnId);
  const next = columnInput(body, Math.max(QUESTION_MAX, old.question.length));
  const stale = next.question !== old.question || next.kind !== old.kind || next.options.join("\n") !== old.options.join("\n");
  await db.query("UPDATE review_columns SET label = $2, question = $3, kind = $4, options = $5 WHERE id = $1", [columnId, next.label, next.question, next.kind, next.options]);
  if (stale) await db.query("UPDATE review_cells SET stale = true WHERE column_id = $1", [columnId]);
  await audit(db, orgId, userId, "review.column_changed", next.label, { tableId: old.table_id, columnId });
  return { stale };
}
