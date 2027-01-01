import "server-only";
import { notWalledSql } from "./access";
import { isUuid, withOrg, type Db } from "./db";

// Search the audit log by person, action, matter and date.

export type AuditFilter = { user: string; action: string; matter: string; from: string; to: string };

export type AuditRow = { id: string; created_at: Date; actor: string; action: string; target: string; detail: Record<string, unknown> };

export const PAGE_LIMIT = 500;
const EXPORT_LIMIT = 100_000;
const DATE_LENGTH = "yyyy-mm-dd".length;
const FIELD_MAX = 80;

/** A yyyy-mm-dd date, or "" when the value is not one. */
function isoDate(value: string): string {
  if (value.length !== DATE_LENGTH) return "";
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, DATE_LENGTH) !== value ? "" : value;
}

/** Read filters from a URL's search params (the page form or the CSV link). */
export function auditFilter(params: Record<string, string | string[] | undefined>): AuditFilter {
  const one = (k: string): string => {
    const v = params[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  return {
    user: isUuid(one("user")) ? one("user") : "",
    action: one("action").trim().slice(0, FIELD_MAX),
    matter: isUuid(one("matter")) ? one("matter") : "",
    from: isoDate(one("from")),
    to: isoDate(one("to")),
  };
}

export function filterQuery(f: AuditFilter): string {
  return new URLSearchParams(Object.entries(f).filter(([, v]) => v !== "")).toString();
}

// ---------------------------------------------------------------------------
// Matters the reader is walled off from
// ---------------------------------------------------------------------------

/** What the page and the CSV say when the reader is walled off from a matter. */
export const HIDDEN_NOTE = "Some entries are hidden because you're walled off from a matter.";

/** A matter name this short could be part of any word, so only a target that is exactly the name counts. */
const NAME_MIN = 4;
// An id inside an event's details. Matches "bc56dec7-b850-4904-8e82-487896897496"; rejects "2026-03-14".
// https://regex101.com/?regex=%5B0-9a-f%5D%7B8%7D%28-%5B0-9a-f%5D%7B4%7D%29%7B3%7D-%5B0-9a-f%5D%7B12%7D&testString=bc56dec7-b850-4904-8e82-487896897496
const ID_SQL = "'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'";
/** Detail fields that name a person, the firm or something shared by every matter. They never tell which matter an event is about. */
const SHARED_KEYS = ["userId", "user", "from", "to", "fromId", "toId", "actorId", "orgId", "playbookId", "clauseId", "promptId", "formId", "connectionId", "watchId", "workflowId"];

/**
 * SQL tables for a reader ($1), ending in `hidden_events`: the events about their walled matters.
 * Many events hold only the id of a file, a thread or a table, so those ids are looked up (`live_ids`). Things deleted
 * since are found through older events that tie them to the matter (`gone_first`, `gone_ids`). Events that hold no id
 * are matched by name (`hidden_names`).
 */
const HIDDEN = `w AS MATERIALIZED (SELECT m.id, m.name FROM walls x JOIN matters m ON m.id = x.matter_id WHERE x.user_id = $1),
  v AS MATERIALIZED (SELECT id, name FROM vaults WHERE matter_id IN (SELECT id FROM w)),
  c AS MATERIALIZED (SELECT id, title FROM chats WHERE matter_id IN (SELECT id FROM w) OR vault_id IN (SELECT id FROM v)),
  d AS MATERIALIZED (SELECT id, filename FROM documents WHERE vault_id IN (SELECT id FROM v)),
  t AS MATERIALIZED (SELECT id, name FROM review_tables WHERE vault_id IN (SELECT id FROM v)),
  s AS MATERIALIZED (SELECT id, name FROM spaces WHERE matter_id IN (SELECT id FROM w)),
  live_ids AS MATERIALIZED (
    SELECT id FROM w UNION SELECT id FROM v UNION SELECT id FROM c UNION SELECT id FROM d UNION SELECT id FROM t UNION SELECT id FROM s
    UNION SELECT id FROM task_plans WHERE chat_id IN (SELECT id FROM c)
    UNION SELECT id FROM workflow_runs r WHERE matter_id IN (SELECT id FROM w) OR EXISTS (SELECT 1 FROM w WHERE w.id = ANY(r.file_matters))
    UNION SELECT id FROM docket_links WHERE matter_id IN (SELECT id FROM w)
    UNION SELECT id FROM dms_links WHERE matter_id IN (SELECT id FROM w)
    UNION SELECT id FROM demands WHERE matter_id IN (SELECT id FROM w)
    UNION SELECT id FROM record_requests WHERE matter_id IN (SELECT id FROM w)
    UNION SELECT id FROM data_exports WHERE matter_id IN (SELECT id FROM w)
    UNION SELECT id FROM fact_runs WHERE vault_id IN (SELECT id FROM v)
    UNION SELECT id FROM facts WHERE vault_id IN (SELECT id FROM v)
    UNION SELECT id FROM document_sets WHERE vault_id IN (SELECT id FROM v)
    UNION SELECT id FROM folders WHERE vault_id IN (SELECT id FROM v)
    UNION SELECT id FROM upload_batches WHERE vault_id IN (SELECT id FROM v)
    UNION SELECT id FROM playbook_reviews WHERE document_id IN (SELECT id FROM d)
    UNION SELECT id FROM full_reviews WHERE document_id IN (SELECT id FROM d)
    UNION SELECT id FROM checklists WHERE document_id IN (SELECT id FROM d)),
  kept_ids AS MATERIALIZED (
    SELECT id FROM matters UNION SELECT id FROM vaults UNION SELECT id FROM chats UNION SELECT id FROM documents UNION SELECT id FROM review_tables UNION SELECT id FROM spaces
    UNION SELECT user_id FROM audit_events WHERE user_id IS NOT NULL UNION SELECT user_id FROM memberships),
  pairs AS MATERIALIZED (
    SELECT e.id AS event, i.m[1]::uuid AS id FROM audit_events e, regexp_matches((e.detail - $2::text[])::text || ' ' || e.target, ${ID_SQL}, 'g') AS i(m)),
  gone_first AS MATERIALIZED (
    SELECT id FROM pairs WHERE event IN (SELECT event FROM pairs WHERE id IN (SELECT id FROM live_ids)) EXCEPT SELECT id FROM kept_ids),
  gone_ids AS MATERIALIZED (
    SELECT id FROM pairs WHERE event IN (SELECT event FROM pairs WHERE id IN (SELECT id FROM gone_first)) EXCEPT SELECT id FROM kept_ids),
  hidden_names AS MATERIALIZED (
    SELECT lower(name) AS name FROM w UNION SELECT lower(name) FROM v UNION SELECT lower(title) FROM c UNION SELECT lower(filename) FROM d UNION SELECT lower(name) FROM t UNION SELECT lower(name) FROM s
    UNION SELECT lower(case_name) FROM docket_links WHERE matter_id IN (SELECT id FROM w)
    UNION SELECT lower(workspace_name) FROM dms_links WHERE matter_id IN (SELECT id FROM w)),
  hidden_events AS MATERIALIZED (
    SELECT event FROM pairs WHERE id IN (SELECT id FROM live_ids UNION SELECT id FROM gone_first UNION SELECT id FROM gone_ids)
    UNION SELECT e.id FROM audit_events e JOIN hidden_names n ON n.name = lower(e.target) WHERE NOT EXISTS (SELECT 1 FROM pairs p WHERE p.event = e.id))`;

/** SQL that is true for an event the reader may see. Needs the HIDDEN tables. */
const NOT_HIDDEN = `NOT EXISTS (SELECT 1 FROM hidden_events h WHERE h.event = e.id)
  AND NOT EXISTS (SELECT 1 FROM w WHERE lower(e.target) = lower(w.name) OR (length(w.name) >= ${NAME_MIN} AND strpos(lower(e.target || ' ' || e.detail::text), lower(w.name)) > 0))`;

/** Whether the reader is walled off from any matter, so the log leaves something out. */
export async function auditHides(orgId: string, viewerId: string): Promise<boolean> {
  return withOrg(orgId, async (db) => hasWalls(db, viewerId));
}

const hasWalls = async (db: Db, viewerId: string): Promise<boolean> => (await db.query("SELECT 1 FROM walls WHERE user_id = $1 LIMIT 1", [viewerId])).rows.length > 0;

/**
 * Events that match the filter, newest first. Admins only (the caller checks).
 * Leaves out everything about matters the reader is walled off from; the caller shows HIDDEN_NOTE.
 */
export async function searchAudit(orgId: string, viewerId: string, f: AuditFilter, forExport = false): Promise<AuditRow[]> {
  return withOrg(orgId, async (db) => {
    const walled = await hasWalls(db, viewerId);
    const { sql, args } = auditSql(f, forExport, walled ? [viewerId, SHARED_KEYS] : []);
    return (await db.query<AuditRow>(sql, args)).rows;
  });
}

/** The search as SQL. With `hide` (the reader and the shared keys), events in their walled matters are left out. */
function auditSql(f: AuditFilter, forExport: boolean, hide: unknown[]): { sql: string; args: unknown[] } {
  const where: string[] = hide.length ? [NOT_HIDDEN] : [];
  const args: unknown[] = [...hide];
  const add = (sql: (n: number) => string, value: unknown): void => {
    args.push(value);
    where.push(sql(args.length));
  };
  if (f.user) add((n) => `e.user_id = $${n}`, f.user);
  if (f.action) add((n) => `e.action ILIKE $${n}`, `${f.action.replaceAll("\\", "").replaceAll("%", "").replaceAll("_", "\\_")}%`);
  if (f.matter) add((n) => `(e.detail->>'matterId' = $${n} OR strpos(e.detail::text, $${n}) > 0)`, f.matter);
  if (f.from) add((n) => `e.created_at >= $${n}::date`, f.from);
  if (f.to) add((n) => `e.created_at < $${n}::date + 1`, f.to);
  const sql = `${hide.length ? `WITH ${HIDDEN} ` : ""}SELECT e.id, e.created_at, coalesce(nullif(u.name, ''), nullif(e.actor, ''), '') AS actor, e.action, e.target, e.detail
                 FROM audit_events e LEFT JOIN users u ON u.id = e.user_id
                ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
                ORDER BY e.created_at DESC, e.id DESC LIMIT ${forExport ? EXPORT_LIMIT : PAGE_LIMIT}`;
  return { sql, args };
}

/** People who appear in the firm's audit log, including former members. */
export async function auditPeople(orgId: string): Promise<{ id: string; name: string }[]> {
  const rows = await withOrg(orgId, async (db) =>
    (
      await db.query<{ id: string; name: string }>(
        `SELECT DISTINCT ON (e.user_id) e.user_id AS id, coalesce(nullif(u.name, ''), nullif(e.actor, ''), u.email, 'Former member') AS name
           FROM audit_events e LEFT JOIN users u ON u.id = e.user_id
          WHERE e.user_id IS NOT NULL ORDER BY e.user_id`,
      )
    ).rows,
  );
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

/** Every action in the firm's log, for the filter list. */
export async function auditActions(orgId: string): Promise<string[]> {
  const rows = await withOrg(orgId, async (db) => (await db.query<{ action: string }>("SELECT DISTINCT action FROM audit_events")).rows);
  return rows.map((r) => r.action).sort();
}

/** Matters, for the filter list, without those the reader is walled off from. */
export async function auditMatters(orgId: string, viewerId: string): Promise<{ id: string; name: string }[]> {
  return withOrg(orgId, async (db) => (await db.query<{ id: string; name: string }>(`SELECT m.id, m.name FROM matters m WHERE ${notWalledSql("m.id", "$1")} ORDER BY m.name`, [viewerId])).rows);
}
