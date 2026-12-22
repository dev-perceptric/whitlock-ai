import "server-only";
import { notWalledSql } from "./access";
import { ON_DEFAULT_MODEL } from "./ai";
import { costOf, pricesFrom, type Tokens } from "./ai-price";
import type { AuditRow } from "./audit-search";
import { withOrg, type Db } from "./db";
import { monthKey } from "./usage";

// The AI use page (admins) and the "My activity" page (everyone, for their own work).

/** cost is null when the server's model has no known price. */
export type UseLine = { id: string; name: string; note: string; tokens: number; calls: number; cost: number | null };
export type PersonLine = UseLine & { uploads: number };
export type UsageReport = {
  month: string;
  /** Months with any AI use, newest first. Always includes this month. */
  months: string[];
  total: { tokens: number; calls: number; cost: number | null };
  /** Tokens used before details were kept, so they are in the total only. */
  earlier: number;
  matters: UseLine[];
  people: PersonLine[];
  kinds: UseLine[];
};

const NO_MATTER = "No matter";
const HIDDEN_MATTER = "A matter you can't see";
const NO_PERSON = "Background work";
const ACTIVITY_LIMIT = 200;
const ACTIVITY_MONTHS = 6;
// A first of the month. Matches "2026-12-01"; rejects "2026-12-15" and "2026-13-01".
// https://regex101.com/?regex=%5E%5Cd%7B4%7D-%280%5B1-9%5D%7C1%5B0-2%5D%29-01%24&flags=g&testString=2026-12-01
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])-01$/;

type Row = { id: string | null; name: string | null; note: string | null; input: string; output: string; cache_read: string; cache_write: string; calls: number };

const SUMS = `sum(a.input_tokens) AS input, sum(a.output_tokens) AS output, sum(a.cache_read_tokens) AS cache_read,
              sum(a.cache_write_tokens) AS cache_write, count(*)::int AS calls`;
const IN_MONTH = "(a.created_at AT TIME ZONE 'UTC') >= $1::date AND (a.created_at AT TIME ZONE 'UTC') < $1::date + interval '1 month'";

const split = (r: Row): Tokens => ({ input: Number(r.input), output: Number(r.output), cacheRead: Number(r.cache_read), cacheWrite: Number(r.cache_write) });

function toLine(r: Row, fallback: string): UseLine {
  const t = split(r);
  const prices = pricesFrom(process.env, ON_DEFAULT_MODEL);
  return {
    id: r.id ?? "",
    name: r.name ?? fallback,
    note: r.note ?? "",
    tokens: t.input + t.output + t.cacheRead + t.cacheWrite,
    calls: r.calls,
    cost: prices && costOf(t, prices),
  };
}

const lines = (rows: Row[], fallback: string): UseLine[] => rows.map((r) => toLine(r, fallback)).sort((a, b) => b.tokens - a.tokens || a.name.localeCompare(b.name));

/** Files each person added in the month. Someone who only uploaded still gets a line. */
async function withUploads(db: Db, month: string, people: UseLine[]): Promise<PersonLine[]> {
  const r = await db.query<{ id: string; name: string; note: string; uploads: number }>(
    `SELECT u.id, coalesce(nullif(u.name, ''), u.email) AS name, u.email AS note, count(*)::int AS uploads
       FROM documents d JOIN users u ON u.id = d.created_by
      WHERE (d.created_at AT TIME ZONE 'UTC') >= $1::date AND (d.created_at AT TIME ZONE 'UTC') < $1::date + interval '1 month'
      GROUP BY u.id, u.name, u.email ORDER BY 4 DESC, 2`,
    [month],
  );
  const count = new Map(r.rows.map((x) => [x.id, x.uploads]));
  const seen = new Set(people.map((p) => p.id));
  const none = pricesFrom(process.env, ON_DEFAULT_MODEL) ? 0 : null;
  return [...people.map((p) => ({ ...p, uploads: count.get(p.id) ?? 0 })), ...r.rows.filter((x) => !seen.has(x.id)).map((x) => ({ ...x, tokens: 0, calls: 0, cost: none }))];
}

async function monthsWithUse(db: Db): Promise<string[]> {
  const r = await db.query<{ month: string }>("SELECT to_char(month, 'YYYY-MM-DD') AS month FROM ai_usage ORDER BY month DESC");
  return Array.from(new Set([monthKey(new Date()), ...r.rows.map((x) => x.month)])).sort().reverse();
}

/** Where one month's AI use went. Admins only (the caller checks). Matters the reader is walled off from have no name. */
export async function usageReport(orgId: string, viewerId: string, wanted = ""): Promise<UsageReport> {
  const month = MONTH_RE.test(wanted) ? wanted : monthKey(new Date());
  return withOrg(orgId, async (db) => {
    const matters = await db.query<Row>(
      `SELECT CASE WHEN ${notWalledSql("m.id", "$2")} THEN m.id END AS id,
              CASE WHEN m.id IS NULL THEN NULL WHEN ${notWalledSql("m.id", "$2")} THEN m.name ELSE $3 END AS name,
              CASE WHEN ${notWalledSql("m.id", "$2")} THEN m.number END AS note, ${SUMS}
         FROM ai_calls a LEFT JOIN matters m ON m.id = a.matter_id WHERE ${IN_MONTH} GROUP BY m.id, m.name, m.number`,
      [month, viewerId, HIDDEN_MATTER],
    );
    const people = await db.query<Row>(
      `SELECT u.id, coalesce(nullif(u.name, ''), u.email) AS name, u.email AS note, ${SUMS}
         FROM ai_calls a LEFT JOIN users u ON u.id = a.user_id WHERE ${IN_MONTH} GROUP BY u.id, u.name, u.email`,
      [month],
    );
    const kinds = await db.query<Row>(`SELECT a.task AS id, a.task AS name, '' AS note, ${SUMS} FROM ai_calls a WHERE ${IN_MONTH} GROUP BY a.task`, [month]);
    const all = await db.query<{ tokens: string; calls: number }>("SELECT input_tokens + output_tokens AS tokens, calls FROM ai_usage WHERE month = $1::date", [month]);
    const byKind = lines(kinds.rows, "Other");
    const known = byKind.reduce((n, k) => n + k.tokens, 0);
    const tokens = Number(all.rows[0]?.tokens ?? 0);
    const costs = byKind.map((k) => k.cost);
    return {
      month,
      months: await monthsWithUse(db),
      total: { tokens, calls: all.rows[0]?.calls ?? 0, cost: costs.includes(null) ? null : costs.reduce<number>((n, c) => n + (c ?? 0), 0) },
      earlier: Math.max(0, tokens - known),
      matters: lines(matters.rows, NO_MATTER),
      people: await withUploads(db, month, lines(people.rows, NO_PERSON)),
      kinds: byKind,
    };
  });
}

export type MyActivity = { events: AuditRow[]; months: { month: string; tokens: number; calls: number }[] };

/** What one person did, newest first, and their AI use for the last few months. */
export async function myActivity(orgId: string, userId: string): Promise<MyActivity> {
  return withOrg(orgId, async (db) => {
    const events = await db.query<AuditRow>(
      `SELECT e.id, e.created_at, e.actor, e.action, e.target, e.detail FROM audit_events e
        WHERE e.user_id = $1 AND NOT EXISTS (SELECT 1 FROM walls w WHERE w.user_id = $1 AND w.matter_id::text = e.detail->>'matterId')
        ORDER BY e.created_at DESC, e.id DESC LIMIT $2`,
      [userId, ACTIVITY_LIMIT],
    );
    const months = await db.query<{ month: string; tokens: string; calls: number }>(
      "SELECT to_char(month, 'YYYY-MM-DD') AS month, input_tokens + output_tokens AS tokens, calls FROM ai_usage_users WHERE user_id = $1 ORDER BY month DESC LIMIT $2",
      [userId, ACTIVITY_MONTHS],
    );
    return { events: events.rows, months: months.rows.map((m) => ({ ...m, tokens: Number(m.tokens) })) };
  });
}
