import "server-only";
import { query, withOrg } from "./db";

// Product numbers for the Whitlock team: signups, trial-to-paid, active people and feature use.
// Counts only. No file names, questions or other client text leave a firm's rows.

const WEEKS = 8;
const ACTIVE_DAYS = 7;
const MONTH_DAYS = 28;
const FEATURE_DAYS = 30;
/** Length of "2026-01-31". */
const ISO_DATE = 10;

/** People whose email is in STAFF_EMAILS can see the numbers page. */
export function isStaff(email: string): boolean {
  const list = (process.env.STAFF_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

export type Numbers = {
  firms: number;
  people: number;
  signupsByWeek: { week: string; firms: number }[];
  billing: Record<string, number>;
  trialToPaid: { paid: number; decided: number };
  activePeople: { week: number; month: number };
  features: { feature: string; events: number; firms: number }[];
};

export async function productNumbers(): Promise<Numbers> {
  const totals = await query<{ firms: number; people: number }>(
    "SELECT (SELECT count(*) FROM organizations)::int AS firms, (SELECT count(*) FROM users)::int AS people",
  );
  const weeks = await query<{ week: Date; firms: number }>(
    `SELECT w AS week, (SELECT count(*) FROM organizations o WHERE date_trunc('week', o.created_at) = w)::int AS firms
       FROM generate_series(date_trunc('week', now()) - make_interval(weeks => $1 - 1), date_trunc('week', now()), interval '1 week') AS w
      ORDER BY w`,
    [WEEKS],
  );
  const billing = await query<{ billing_status: string; n: number }>("SELECT billing_status, count(*)::int AS n FROM organizations GROUP BY billing_status");
  // A firm has decided once it paid or its trial ran out.
  const paid = await query<{ paid: number; decided: number }>(
    `SELECT count(*) FILTER (WHERE stripe_subscription_id IS NOT NULL OR billing_status IN ('active', 'past_due'))::int AS paid,
            count(*) FILTER (WHERE stripe_subscription_id IS NOT NULL OR billing_status IN ('active', 'past_due') OR trial_ends_at < now())::int AS decided
       FROM organizations`,
  );
  const firms = await query<{ id: string }>("SELECT id FROM organizations");
  const perFirm = await Promise.all(firms.map((f) => withOrg(f.id, (db) => firmActivity(db))));
  const week = new Set(perFirm.flatMap((p) => p.week));
  const month = new Set(perFirm.flatMap((p) => p.month));
  const features = new Map<string, { events: number; firms: number }>();
  perFirm.flatMap((p) => p.features).forEach((f) => {
    const now = features.get(f.feature) ?? { events: 0, firms: 0 };
    features.set(f.feature, { events: now.events + f.events, firms: now.firms + 1 });
  });
  return {
    firms: totals[0].firms,
    people: totals[0].people,
    signupsByWeek: weeks.map((w) => ({ week: w.week.toISOString().slice(0, ISO_DATE), firms: w.firms })),
    billing: Object.fromEntries(billing.map((b) => [b.billing_status, b.n])),
    trialToPaid: paid[0],
    activePeople: { week: week.size, month: month.size },
    features: Array.from(features.entries())
      .map(([feature, v]) => ({ feature, ...v }))
      .sort((a, b) => b.firms - a.firms || b.events - a.events),
  };
}

type Db = Parameters<Parameters<typeof withOrg>[1]>[0];

/** One firm's active people and feature counts, read inside that firm. */
async function firmActivity(db: Db): Promise<{ week: string[]; month: string[]; features: { feature: string; events: number }[] }> {
  const people = await db.query<{ user_id: string; recent: boolean }>(
    `SELECT user_id, bool_or(created_at > now() - make_interval(days => $1)) AS recent
       FROM audit_events WHERE user_id IS NOT NULL AND created_at > now() - make_interval(days => $2)
      GROUP BY user_id`,
    [ACTIVE_DAYS, MONTH_DAYS],
  );
  const features = await db.query<{ feature: string; events: number }>(
    `SELECT split_part(action, '.', 1) AS feature, count(*)::int AS events
       FROM audit_events WHERE created_at > now() - make_interval(days => $1) AND action NOT LIKE 'sample.%'
      GROUP BY 1`,
    [FEATURE_DAYS],
  );
  return { week: people.rows.filter((p) => p.recent).map((p) => p.user_id), month: people.rows.map((p) => p.user_id), features: features.rows };
}
