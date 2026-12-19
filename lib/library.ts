import "server-only";
import { query, withOrg, type Db } from "./db";
import type { OrgContext } from "./auth";
import { isAdmin } from "./roles";
import { COLUMN_SETS, KINDS, STARTER_PROMPTS, type ColumnKind, type PresetColumn } from "./presets";
import { BAD_REQUEST, FORBIDDEN, HttpError, notFound, str } from "./errors";

export type SavedPrompt = {
  id: string;
  title: string;
  prompt: string;
  created_by: string | null;
  author: string | null;
  updated_at: Date;
};

export type SavedColumnSet = {
  id: string;
  name: string;
  description: string;
  columns: PresetColumn[];
  created_by: string | null;
  author: string | null;
  updated_at: Date;
};

export const MAX_SET_COLUMNS = 20;
const TITLE_MAX = 120;
const PROMPT_MAX = 20000;
const DESC_MAX = 500;
const LABEL_MAX = 60;
const QUESTION_MAX = 1000;

/** Writes the starter prompts and column sets into a firm's Library. They have no author, so only admins can change them. */
export async function seedLibrary(db: Db, orgId: string): Promise<void> {
  await Promise.all([
    ...STARTER_PROMPTS.map((p) =>
      db.query("INSERT INTO saved_prompts (org_id, title, prompt, created_by) VALUES ($1, $2, $3, $4)", [orgId, p.title, p.prompt, null]),
    ),
    ...COLUMN_SETS.map((s) =>
      db.query("INSERT INTO column_sets (org_id, name, description, columns, created_by) VALUES ($1, $2, $3, $4, $5)", [
        orgId,
        s.name,
        s.description,
        JSON.stringify(s.columns),
        null,
      ]),
    ),
  ]);
}

/**
 * Firms made before the Library moved into the database get the starter items once.
 * The settings flag is claimed in one UPDATE, so two requests at once cannot both seed.
 */
export async function ensureLibrary(orgId: string): Promise<void> {
  const claimed = await query(
    `UPDATE organizations SET settings = settings || '{"library": true}'::jsonb
      WHERE id = $1 AND NOT (settings ? 'library') RETURNING id`,
    [orgId],
  );
  if (!claimed.length) return;
  await withOrg(orgId, (db) => seedLibrary(db, orgId));
}

export async function listPrompts(db: Db): Promise<SavedPrompt[]> {
  const r = await db.query<SavedPrompt>(
    `SELECT p.id, p.title, p.prompt, p.created_by, u.name AS author, p.updated_at
       FROM saved_prompts p LEFT JOIN users u ON u.id = p.created_by
      ORDER BY lower(p.title)`,
  );
  return r.rows;
}

export async function listColumnSets(db: Db): Promise<SavedColumnSet[]> {
  const r = await db.query<SavedColumnSet>(
    `SELECT s.id, s.name, s.description, s.columns, s.created_by, u.name AS author, s.updated_at
       FROM column_sets s LEFT JOIN users u ON u.id = s.created_by
      ORDER BY lower(s.name)`,
  );
  return r.rows;
}

export async function getColumnSet(db: Db, id: string): Promise<SavedColumnSet | null> {
  const r = await db.query<SavedColumnSet>(
    "SELECT id, name, description, columns, created_by, NULL AS author, updated_at FROM column_sets WHERE id = $1",
    [id],
  );
  return r.rows[0] ?? null;
}

/** The author can change their own items. Owners and admins can change any item. */
export function canChange(ctx: OrgContext, createdBy: string | null): boolean {
  return isAdmin(ctx.role) || (createdBy !== null && createdBy === ctx.user.id);
}

/** Loads an item's author and throws when the user may not change it. */
export async function requireChange(db: Db, ctx: OrgContext, table: "saved_prompts" | "column_sets", id: string): Promise<void> {
  const r = await db.query<{ created_by: string | null }>(`SELECT created_by FROM ${table} WHERE id = $1`, [id]);
  if (!r.rows.length) throw notFound(table === "saved_prompts" ? "Prompt" : "Column set");
  if (!canChange(ctx, r.rows[0].created_by)) throw new HttpError(FORBIDDEN, "Only the author or a firm admin can change this.");
}

export function promptInput(body: Record<string, unknown>): { title: string; prompt: string } {
  return { title: str(body.title, "Title", TITLE_MAX), prompt: str(body.prompt, "Prompt", PROMPT_MAX) };
}

function columnInput(value: unknown): PresetColumn {
  const c = (value ?? {}) as Record<string, unknown>;
  const kind = typeof c.kind === "string" && (KINDS as readonly string[]).includes(c.kind) ? (c.kind as ColumnKind) : "text";
  return { label: str(c.label, "Column name", LABEL_MAX), question: str(c.question, "Question", QUESTION_MAX), kind };
}

export function columnSetInput(body: Record<string, unknown>, needColumns: boolean) {
  const name = str(body.name, "Name", TITLE_MAX);
  const description = str(body.description, "Description", DESC_MAX, false);
  const list = Array.isArray(body.columns) ? body.columns : [];
  if (needColumns && !list.length) throw new HttpError(BAD_REQUEST, "A column set needs at least one column.");
  if (list.length > MAX_SET_COLUMNS) throw new HttpError(BAD_REQUEST, `A column set can have at most ${MAX_SET_COLUMNS} columns.`);
  return { name, description, columns: list.length ? list.map(columnInput) : null };
}
