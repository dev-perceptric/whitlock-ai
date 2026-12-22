import "server-only";
import { isUuid, withOrg } from "./db";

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

/** Events that match the filter, newest first. Admins only (the caller checks). */
export async function searchAudit(orgId: string, f: AuditFilter, forExport = false): Promise<AuditRow[]> {
  const where: string[] = [];
  const args: unknown[] = [];
  const add = (sql: (n: number) => string, value: unknown): void => {
    args.push(value);
    where.push(sql(args.length));
  };
  if (f.user) add((n) => `e.user_id = $${n}`, f.user);
  if (f.action) add((n) => `e.action ILIKE $${n}`, `${f.action.replaceAll("\\", "").replaceAll("%", "").replaceAll("_", "\\_")}%`);
  if (f.matter) add((n) => `(e.detail->>'matterId' = $${n} OR strpos(e.detail::text, $${n}) > 0)`, f.matter);
  if (f.from) add((n) => `e.created_at >= $${n}::date`, f.from);
  if (f.to) add((n) => `e.created_at < $${n}::date + 1`, f.to);
  const sql = `SELECT e.id, e.created_at, coalesce(nullif(u.name, ''), nullif(e.actor, ''), '') AS actor, e.action, e.target, e.detail
                 FROM audit_events e LEFT JOIN users u ON u.id = e.user_id
                ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
                ORDER BY e.created_at DESC, e.id DESC LIMIT ${forExport ? EXPORT_LIMIT : PAGE_LIMIT}`;
  return withOrg(orgId, async (db) => (await db.query<AuditRow>(sql, args)).rows);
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

/** Matters, for the filter list. */
export async function auditMatters(orgId: string): Promise<{ id: string; name: string }[]> {
  return withOrg(orgId, async (db) => (await db.query<{ id: string; name: string }>("SELECT id, name FROM matters ORDER BY name")).rows);
}
