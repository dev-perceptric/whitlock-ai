import "server-only";
import { notWalledSql, visibleVaultSql } from "./access";
import { withOrg, type Db } from "./db";
import { notify } from "./notifications";

// Limitations dates on injury cases: the last day to file suit. Missing one can end a claim, so
// they alert earlier than contract dates do, and an overdue one stays in view until it is settled.

/** Days before the date when an alert goes out. */
export const SOL_LEAD_DAYS = [180, 90, 30, 7];

export type MatterDeadline = { matter_id: string; matter: string; due_on: string; days_left: number; done: boolean };

const LONG_DATE: Intl.DateTimeFormatOptions = { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" };

/** SQL condition: the person can open injury case `c`. The same rule as requireInjuryCase. */
export function visibleCaseSql(c: string, param: string): string {
  return `(${notWalledSql(`${c}.matter_id`, param)} AND CASE WHEN ${c}.vault_id IS NULL
    THEN EXISTS (SELECT 1 FROM matter_members mm WHERE mm.matter_id = ${c}.matter_id AND mm.user_id = ${param})
      OR EXISTS (SELECT 1 FROM memberships ms WHERE ms.org_id = ${c}.org_id AND ms.user_id = ${param} AND ms.role IN ('owner', 'admin'))
    ELSE EXISTS (SELECT 1 FROM vaults v WHERE v.id = ${c}.vault_id AND ${visibleVaultSql("v", param)}) END)`;
}

/** Limitations dates on open cases this person can see, up to some days ahead. Overdue ones come first. */
export async function matterDeadlines(db: Db, userId: string, days: number): Promise<MatterDeadline[]> {
  const r = await db.query<MatterDeadline>(
    `SELECT c.matter_id, m.name AS matter, c.sol_date::text AS due_on, (c.sol_date - current_date) AS days_left, c.sol_done_at IS NOT NULL AS done
       FROM injury_cases c JOIN matters m ON m.id = c.matter_id
      WHERE c.sol_date <= current_date + $2::int AND m.status = 'open' AND c.stage <> 'settled' AND ${visibleCaseSql("c", "$1")}
      ORDER BY done, c.sol_date, m.name`,
    [userId, days],
  );
  return r.rows;
}

/** The smallest lead time that has started: 40 days away is the 90-day alert. */
function leadFor(daysLeft: number): number | undefined {
  return SOL_LEAD_DAYS.filter((d) => daysLeft <= d).at(-1);
}

/** The matter's team; if that is empty, whoever added the case; if they are gone, the firm's admins. Never anyone walled off. */
export async function recipients(db: Db, matterId: string): Promise<string[]> {
  const r = await db.query<{ user_id: string; rank: number }>(
    `SELECT ms.user_id, CASE WHEN mm.user_id IS NOT NULL THEN 1 WHEN c.created_by = ms.user_id THEN 2 ELSE 3 END AS rank
       FROM injury_cases c JOIN memberships ms ON ms.org_id = c.org_id
       LEFT JOIN matter_members mm ON mm.matter_id = c.matter_id AND mm.user_id = ms.user_id
      WHERE c.matter_id = $1 AND (mm.user_id IS NOT NULL OR c.created_by = ms.user_id OR ms.role IN ('owner', 'admin'))
        AND ${notWalledSql("c.matter_id", "ms.user_id")}`,
    [matterId],
  );
  const best = Math.min(...r.rows.map((x) => x.rank));
  return r.rows.filter((x) => x.rank === best).map((x) => x.user_id);
}

/** Send one firm's limitations alerts due today. Each date and lead time is sent once. */
export async function sendMatterDeadlineAlerts(orgId: string, base: string, today?: string): Promise<number> {
  return withOrg(orgId, async (db) => {
    const due = await db.query<{ matter_id: string; matter: string; due_on: string; days_left: number }>(
      `SELECT c.matter_id, m.name AS matter, c.sol_date::text AS due_on, (c.sol_date - COALESCE($1::date, current_date)) AS days_left
         FROM injury_cases c JOIN matters m ON m.id = c.matter_id
        WHERE c.sol_date BETWEEN COALESCE($1::date, current_date) AND COALESCE($1::date, current_date) + $2::int
          AND c.sol_done_at IS NULL AND c.stage <> 'settled' AND m.status = 'open'`,
      [today ?? null, SOL_LEAD_DAYS[0]],
    );
    return due.rows.reduce(async (prev, d) => {
      const sent = await prev;
      const people = await recipients(db, d.matter_id);
      if (!people.length) return sent;
      const fresh = await db.query(
        "INSERT INTO matter_deadline_alerts (org_id, matter_id, days_before, due_on) VALUES ($1, $2, $3, $4::date) ON CONFLICT DO NOTHING RETURNING matter_id",
        [orgId, d.matter_id, leadFor(d.days_left), d.due_on],
      );
      if (!fresh.rows.length) return sent;
      const left = d.days_left === 0 ? "Today is the last day" : `${d.days_left} ${d.days_left === 1 ? "day" : "days"} left`;
      const date = new Date(`${d.due_on}T00:00:00Z`).toLocaleDateString("en-US", LONG_DATE);
      await notify(
        db,
        orgId,
        people,
        {
          kind: "limitations",
          title: `${left} to file suit: ${d.matter}`,
          body: `The limitations date is ${date}. If suit is already filed, mark it on the matter page and these alerts will stop.`,
          link: `/matters/${d.matter_id}`,
        },
        base,
      );
      return sent + 1;
    }, Promise.resolve(0));
  });
}
