import "server-only";
import type { Db } from "./db";
import { isUuid } from "./db";
import { audit } from "./audit";
import { requireTable, visibleVaultSql } from "./access";
import { HttpError, notFound } from "./errors";
import { notify, REVIEW_KINDS, unreadCount } from "./notifications";
import { appUrl } from "./accounts";
import type { OrgContext } from "./auth";

// Review tables for teams: assign rows, edit cells by hand, comment and @mention.

const MAX_COMMENT = 4000;
const MAX_ANSWER = 4000;
const PREVIEW = 200;
const BAD_REQUEST = 400;

export type Member = { id: string; name: string; email: string };
export type Assignment = { document_id: string; user_id: string };
export type Comment = {
  id: string;
  column_id: string | null;
  document_id: string;
  user_id: string | null;
  author: string | null;
  body: string;
  mentions: string[];
  resolved_at: Date | null;
  created_at: Date;
};
export type Editor = { column_id: string; document_id: string; editor: string | null };

type Actor = { orgId: string; userId: string; userName: string; base: string };
type TableRef = { id: string; vault_id: string; name: string };

export function actorOf(ctx: OrgContext, req: Request): Actor {
  return { orgId: ctx.org.id, userId: ctx.user.id, userName: ctx.user.name, base: appUrl(req) };
}

/** The table, after checking the user's access to its Vault. */
export async function tableFor(db: Db, userId: string, tableId: string, need: "see" | "edit"): Promise<TableRef> {
  const t = await requireTable(db, userId, tableId, need);
  return { id: tableId, vault_id: t.vault_id, name: t.name };
}

export const tableLink = (t: TableRef) => `/vault/${t.vault_id}/review/${t.id}`;

/**
 * Firm members who can see this Vault: the people a row can be assigned to or a comment can mention.
 * Same rules as vaultAccess, written as one query. People walled off from the matter are left out.
 */
export async function teamMembers(db: Db, orgId: string, vaultId: string): Promise<Member[]> {
  const r = await db.query<Member>(
    `SELECT u.id, u.name, u.email
       FROM memberships ms JOIN users u ON u.id = ms.user_id JOIN vaults v ON v.id = $2
      WHERE ms.org_id = $1
        AND NOT EXISTS (SELECT 1 FROM walls w WHERE w.matter_id = v.matter_id AND w.user_id = u.id)
        AND (v.visibility = 'firm' OR ms.role IN ('owner', 'admin') OR v.created_by = u.id
             OR EXISTS (SELECT 1 FROM vault_members vm WHERE vm.vault_id = v.id AND vm.user_id = u.id)
             OR (v.visibility = 'matter' AND EXISTS (SELECT 1 FROM matter_members mm WHERE mm.matter_id = v.matter_id AND mm.user_id = u.id)))
      ORDER BY lower(u.name)`,
    [orgId, vaultId],
  );
  return r.rows;
}

export async function teamState(db: Db, tableId: string): Promise<{ assignments: Assignment[]; comments: Comment[]; editors: Editor[] }> {
  const a = await db.query<Assignment>("SELECT document_id, user_id FROM review_assignments WHERE table_id = $1", [tableId]);
  const c = await db.query<Comment>(
    `SELECT c.id, c.column_id, c.document_id, c.user_id, u.name AS author, c.body, c.mentions, c.resolved_at, c.created_at
       FROM review_comments c LEFT JOIN users u ON u.id = c.user_id
      WHERE c.table_id = $1 ORDER BY c.created_at`,
    [tableId],
  );
  const e = await db.query<Editor>(
    `SELECT rc.column_id, rc.document_id, u.name AS editor
       FROM review_cells rc JOIN review_columns col ON col.id = rc.column_id LEFT JOIN users u ON u.id = rc.edited_by
      WHERE col.table_id = $1 AND rc.manual`,
    [tableId],
  );
  return { assignments: a.rows, comments: c.rows, editors: e.rows };
}

async function requireDocInTable(db: Db, table: TableRef, documentId: unknown): Promise<{ id: string; filename: string }> {
  if (!isUuid(documentId)) throw new HttpError(BAD_REQUEST, "Bad document.");
  const d = await db.query<{ id: string; filename: string }>("SELECT id, filename FROM documents WHERE id = $1 AND vault_id = $2", [documentId, table.vault_id]);
  if (!d.rows.length) throw notFound("Document");
  return d.rows[0];
}

async function requireColumn(db: Db, table: TableRef, columnId: unknown): Promise<{ id: string; label: string }> {
  if (!isUuid(columnId)) throw new HttpError(BAD_REQUEST, "Bad column.");
  const c = await db.query<{ id: string; label: string }>("SELECT id, label FROM review_columns WHERE id = $1 AND table_id = $2", [columnId, table.id]);
  if (!c.rows.length) throw notFound("Column");
  return c.rows[0];
}

/** Assign a row to a person who can see the Vault, or clear it with null. The new reviewer is notified. */
export async function assignRow(db: Db, actor: Actor, table: TableRef, documentId: unknown, userId: unknown): Promise<void> {
  const doc = await requireDocInTable(db, table, documentId);
  if (userId === null) {
    await db.query("DELETE FROM review_assignments WHERE table_id = $1 AND document_id = $2", [table.id, doc.id]);
    await audit(db, actor.orgId, actor.userId, "review.unassigned", table.name, { tableId: table.id, documentId: doc.id });
    return;
  }
  const team = await teamMembers(db, actor.orgId, table.vault_id);
  const person = team.find((m) => m.id === userId);
  if (!person) throw new HttpError(BAD_REQUEST, "That person cannot see this Vault.");
  const prev = await db.query<{ user_id: string }>("SELECT user_id FROM review_assignments WHERE table_id = $1 AND document_id = $2", [table.id, doc.id]);
  await db.query(
    `INSERT INTO review_assignments (org_id, table_id, document_id, user_id, assigned_by) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (table_id, document_id) DO UPDATE SET user_id = EXCLUDED.user_id, assigned_by = EXCLUDED.assigned_by, assigned_at = now()`,
    [actor.orgId, table.id, doc.id, person.id, actor.userId],
  );
  await audit(db, actor.orgId, actor.userId, "review.assigned", table.name, { tableId: table.id, documentId: doc.id, to: person.id });
  if (person.id === actor.userId || prev.rows[0]?.user_id === person.id) return;
  await notify(
    db,
    actor.orgId,
    [person.id],
    { kind: "assigned", title: `${actor.userName} assigned you ${doc.filename} in "${table.name}"`, body: "Check the row and mark it verified or flagged.", link: `${tableLink(table)}?doc=${doc.id}` },
    actor.base,
  );
}

/** Add a comment on a cell (or a whole row when columnId is null). Mentioned people are notified. */
export async function addComment(
  db: Db,
  actor: Actor,
  table: TableRef,
  input: { columnId: unknown; documentId: unknown; body: unknown; mentions: unknown },
): Promise<string> {
  const doc = await requireDocInTable(db, table, input.documentId);
  const column = input.columnId === null || input.columnId === undefined ? null : await requireColumn(db, table, input.columnId);
  const body = typeof input.body === "string" ? input.body.trim() : "";
  if (!body) throw new HttpError(BAD_REQUEST, "Write a comment first.");
  if (body.length > MAX_COMMENT) throw new HttpError(BAD_REQUEST, `Keep comments under ${MAX_COMMENT} characters.`);
  const asked = Array.isArray(input.mentions) ? input.mentions.filter(isUuid) : [];
  const team = await teamMembers(db, actor.orgId, table.vault_id);
  const mentions = team.filter((m) => asked.includes(m.id)).map((m) => m.id);
  const r = await db.query<{ id: string }>(
    `INSERT INTO review_comments (org_id, table_id, column_id, document_id, user_id, body, mentions)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [actor.orgId, table.id, column?.id ?? null, doc.id, actor.userId, body, mentions],
  );
  await audit(db, actor.orgId, actor.userId, "review.commented", table.name, { tableId: table.id, documentId: doc.id, mentions: mentions.length });
  const where = column ? `${column.label} for ${doc.filename}` : doc.filename;
  const cell = column ? `&col=${column.id}` : "";
  await notify(
    db,
    actor.orgId,
    mentions.filter((m) => m !== actor.userId),
    { kind: "mention", title: `${actor.userName} mentioned you on ${where} in "${table.name}"`, body: body.slice(0, PREVIEW), link: `${tableLink(table)}?doc=${doc.id}${cell}` },
    actor.base,
  );
  return r.rows[0].id;
}

export async function resolveComment(db: Db, actor: Actor, table: TableRef, commentId: string, resolved: boolean): Promise<void> {
  const r = resolved
    ? await db.query("UPDATE review_comments SET resolved_at = now(), resolved_by = $3 WHERE id = $1 AND table_id = $2", [commentId, table.id, actor.userId])
    : await db.query("UPDATE review_comments SET resolved_at = NULL, resolved_by = NULL WHERE id = $1 AND table_id = $2", [commentId, table.id]);
  if (!r.rowCount) throw notFound("Comment");
}

/**
 * Change a cell's answer by hand. The AI's answer is kept so it can be put back.
 * `answer` null puts the AI answer back.
 */
export async function editCell(db: Db, actor: Actor, table: TableRef, input: { columnId: unknown; documentId: unknown; answer: unknown }): Promise<void> {
  const doc = await requireDocInTable(db, table, input.documentId);
  const column = await requireColumn(db, table, input.columnId);
  if (input.answer === null) {
    const r = await db.query(
      `UPDATE review_cells SET answer = ai_answer, found = ai_found, manual = false, edited_by = NULL, edited_at = NULL, updated_at = now()
        WHERE column_id = $1 AND document_id = $2 AND manual`,
      [column.id, doc.id],
    );
    if (!r.rowCount) throw new HttpError(BAD_REQUEST, "This cell has no AI answer to put back.");
    await audit(db, actor.orgId, actor.userId, "review.cell_restored", table.name, { tableId: table.id, columnId: column.id, documentId: doc.id });
    return;
  }
  const answer = typeof input.answer === "string" ? input.answer.trim() : "";
  if (!answer) throw new HttpError(BAD_REQUEST, "Write an answer first.");
  if (answer.length > MAX_ANSWER) throw new HttpError(BAD_REQUEST, `Keep answers under ${MAX_ANSWER} characters.`);
  // Someone just checked this answer, so it is no longer out of date.
  await db.query(
    `INSERT INTO review_cells (org_id, column_id, document_id, status, answer, found, manual, edited_by, edited_at)
     VALUES ($1, $2, $3, 'done', $4, true, true, $5, now())
     ON CONFLICT (column_id, document_id) DO UPDATE
       SET ai_answer = CASE WHEN review_cells.manual THEN review_cells.ai_answer ELSE review_cells.answer END,
           ai_found = CASE WHEN review_cells.manual THEN review_cells.ai_found ELSE review_cells.found END,
           answer = EXCLUDED.answer, found = true, status = 'done', manual = true, stale = false,
           edited_by = EXCLUDED.edited_by, edited_at = now(), updated_at = now()`,
    [actor.orgId, column.id, doc.id, answer, actor.userId],
  );
  await audit(db, actor.orgId, actor.userId, "review.cell_edited", table.name, { tableId: table.id, columnId: column.id, documentId: doc.id });
}

/** Unread mentions and assignments plus assigned rows not yet verified or flagged: the sidebar count. */
export async function reviewWaiting(db: Db, userId: string): Promise<number> {
  const r = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n
       FROM review_assignments a JOIN review_tables t ON t.id = a.table_id JOIN vaults v ON v.id = t.vault_id
      WHERE a.user_id = $1 AND ${visibleVaultSql("v", "$1")}
        AND NOT EXISTS (SELECT 1 FROM review_rows r WHERE r.table_id = a.table_id AND r.document_id = a.document_id)`,
    [userId],
  );
  return r.rows[0].n + (await unreadCount(db, userId, REVIEW_KINDS));
}

export type AssignedTable = { id: string; name: string; vault_id: string; open: number };

/** Tables with rows assigned to this person that are still open. */
export async function assignedTables(db: Db, userId: string): Promise<AssignedTable[]> {
  const r = await db.query<AssignedTable>(
    `SELECT t.id, t.name, t.vault_id, count(*)::int AS open
       FROM review_assignments a JOIN review_tables t ON t.id = a.table_id JOIN vaults v ON v.id = t.vault_id
      WHERE a.user_id = $1 AND ${visibleVaultSql("v", "$1")}
        AND NOT EXISTS (SELECT 1 FROM review_rows r WHERE r.table_id = a.table_id AND r.document_id = a.document_id)
      GROUP BY t.id ORDER BY max(a.assigned_at) DESC`,
    [userId],
  );
  return r.rows;
}
