import "server-only";
import { withOrg, type Db } from "./db";
import { recipients, visibleCaseSql } from "./matter-deadlines";
import { notify } from "./notifications";
import { requestsPath, syncRequests } from "./request-store";

// Reminders about records requests: a week before an answer is due, and once when it is late. They
// go out by email and into calendars, so they name the matter and never the patient or the provider.

/** Days before the due date when a reminder goes out. */
const LEAD_DAYS = 7;

export { requestsPath };
export type RequestDeadline = { matter_id: string; matter: string; due_on: string; days_left: number; requests: number };

/** SQL condition: request `r` on case `c` and matter `m` is out, and something it asked for has not come. */
const OUTSTANDING = `r.status IN ('sent', 'part') AND m.status = 'open' AND c.stage <> 'settled'
  AND EXISTS (SELECT 1 FROM jsonb_array_elements(r.items) i WHERE i->>'state' IN ('open', 'part'))`;
const FROM = "FROM record_requests r JOIN injury_cases c ON c.matter_id = r.matter_id JOIN matters m ON m.id = r.matter_id";

export const repliesDue = (n: number) => (n === 1 ? "One provider's answer to a records request is due." : `${n} providers' answers to records requests are due.`);

/** Days when answers are due on open cases this person can see, up to some days ahead. Late ones come first. */
export async function requestDeadlines(db: Db, userId: string, days: number): Promise<RequestDeadline[]> {
  const r = await db.query<RequestDeadline>(
    `SELECT r.matter_id, m.name AS matter, r.due_on::text AS due_on, (r.due_on - current_date) AS days_left, count(*)::int AS requests ${FROM}
      WHERE r.due_on <= current_date + $2::int AND ${OUTSTANDING} AND ${visibleCaseSql("c", "$1")}
      GROUP BY r.matter_id, m.name, r.due_on ORDER BY r.due_on, m.name`,
    [userId, days],
  );
  return r.rows;
}

type Due = RequestDeadline & { ids: string[] };

function wording(d: Due): { title: string; body: string } {
  const who = d.requests === 1 ? "One provider hasn't" : `${d.requests} providers haven't`;
  if (d.days_left < 0) return { title: `Records request is late: ${d.matter}`, body: `${who} sent everything by the due date. A second letter is ready for you to check and send.` };
  const when = d.days_left === 0 ? "today" : `in ${d.days_left} ${d.days_left === 1 ? "day" : "days"}`;
  return { title: `Records due ${when}: ${d.matter}`, body: `${who} sent everything yet. A quick call now can help it arrive on time.` };
}

/** Send one firm's reminders for today. Each due date is announced once ahead of time and once when it is late. */
export async function sendRequestAlerts(orgId: string, base: string, today?: string): Promise<number> {
  return withOrg(orgId, async (db) => {
    const soon = `r.due_on <= COALESCE($1::date, current_date) + ${LEAD_DAYS} AND ${OUTSTANDING}`;
    // A file may have answered a request since it was last checked.
    const cases = await db.query<{ matter_id: string }>(`SELECT DISTINCT r.matter_id ${FROM} WHERE ${soon}`, [today ?? null]);
    await cases.rows.reduce(async (prev, c) => {
      await prev;
      await syncRequests(db, orgId, c.matter_id, true);
    }, Promise.resolve());
    const due = await db.query<Due>(
      `SELECT r.matter_id, m.name AS matter, r.due_on::text AS due_on, (r.due_on - COALESCE($1::date, current_date)) AS days_left, count(*)::int AS requests, array_agg(r.id) AS ids ${FROM}
        WHERE ${soon} AND NOT EXISTS (SELECT 1 FROM record_request_alerts a WHERE a.request_id = r.id AND a.due_on = r.due_on AND a.late = (r.due_on < COALESCE($1::date, current_date)))
        GROUP BY r.matter_id, m.name, r.due_on ORDER BY r.due_on, m.name`,
      [today ?? null],
    );
    return due.rows.reduce(async (prev, d) => {
      const sent = await prev;
      const people = await recipients(db, d.matter_id);
      if (!people.length) return sent;
      await db.query("INSERT INTO record_request_alerts (org_id, request_id, late, due_on) SELECT $1, id, $3, $4::date FROM unnest($2::uuid[]) AS id ON CONFLICT DO NOTHING", [orgId, d.ids, d.days_left < 0, d.due_on]);
      await notify(db, orgId, people, { kind: "request_due", ...wording(d), link: requestsPath(d.matter_id) }, base);
      return sent + 1;
    }, Promise.resolve(0));
  });
}
