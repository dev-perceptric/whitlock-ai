import "server-only";
import crypto from "node:crypto";
import { query, withOrg, type Db } from "./db";
import { notify } from "./notifications";
import { hashToken } from "./passwords";
import { upcomingDates, type Upcoming } from "./contract-terms";
import { notFound } from "./errors";

// Alerts before contract dates, and a private calendar link for each person.

/** Days before a date when an alert goes out. */
const QUARTER = 90;
const MONTH = 30;
const WEEK = 7;
export const LEAD_DAYS = [QUARTER, MONTH, WEEK] as const;
const LONGEST_LEAD = LEAD_DAYS[0];
const DAY_MS = 86_400_000;
const TOKEN_BYTES = 24;
const CALENDAR_DAYS = 730;
const SNOOZE_MAX_DAYS = 365;

type Due = { term_id: string; label: string; value: string; due_on: string; filename: string; document_id: string; vault_id: string; matter_id: string | null; created_by: string | null; days_left: number };

/** The smallest lead time that has started for a date: 40 days away is the 90-day alert, 20 days is the 30-day alert. */
export function leadFor(daysLeft: number): number | null {
  const open = LEAD_DAYS.filter((d) => daysLeft <= d);
  return open.length ? open[open.length - 1] : null;
}

const ALERT_TEXT = (d: Due) => ({
  kind: "date_alert",
  title: `${d.label} in ${d.days_left} day${d.days_left === 1 ? "" : "s"}: ${d.filename}`,
  body: `${d.label} is on ${d.due_on}.${d.value ? ` ${d.value}` : ""}`,
  link: `/vault/${d.vault_id}/terms#${d.term_id}`,
});

async function recipients(db: Db, d: Due): Promise<string[]> {
  const owner = d.created_by ? [d.created_by] : [];
  if (!d.matter_id) return owner;
  const r = await db.query<{ user_id: string }>("SELECT user_id FROM matter_members WHERE matter_id = $1", [d.matter_id]);
  const members = r.rows.map((m) => m.user_id);
  return members.length ? members : owner;
}

/** Send the alerts due today for one firm. Each date and lead time is sent once; a snooze sends it again when it ends. */
export async function sendDateAlerts(orgId: string, base: string, today?: string): Promise<number> {
  return withOrg(orgId, async (db) => {
    const due = await db.query<Due>(
      `SELECT t.id AS term_id, t.label, t.value, to_char(t.due_on, 'YYYY-MM-DD') AS due_on, d.filename, d.id AS document_id,
              v.id AS vault_id, v.matter_id, v.created_by, (t.due_on - COALESCE($1::date, current_date)) AS days_left
         FROM contract_terms t JOIN documents d ON d.id = t.document_id JOIN vaults v ON v.id = d.vault_id
        WHERE v.tracks_contracts AND t.due_on IS NOT NULL
          AND t.due_on >= COALESCE($1::date, current_date) AND t.due_on <= COALESCE($1::date, current_date) + $2::int
          AND NOT EXISTS (SELECT 1 FROM date_alerts a WHERE a.term_id = t.id AND a.due_on = t.due_on AND a.done_at IS NOT NULL)`,
      [today ?? null, LONGEST_LEAD],
    );
    const sent = await due.rows.reduce(async (prev, d) => {
      const n = await prev;
      const lead = leadFor(d.days_left);
      if (lead === null) return n;
      const fresh = await db.query<{ id: string }>(
        `INSERT INTO date_alerts (org_id, term_id, days_before, due_on) VALUES ($1, $2, $3, $4::date)
         ON CONFLICT (term_id, days_before, due_on) DO NOTHING RETURNING id`,
        [orgId, d.term_id, lead, d.due_on],
      );
      const woke = fresh.rows[0]
        ? null
        : await db.query<{ id: string }>(
            `UPDATE date_alerts SET snoozed_until = NULL, sent_at = now()
              WHERE term_id = $1 AND days_before = $2 AND due_on = $3::date AND snoozed_until <= COALESCE($4::date, current_date) RETURNING id`,
            [d.term_id, lead, d.due_on, today ?? null],
          );
      if (!fresh.rows[0] && !woke?.rows[0]) return n;
      await notify(db, orgId, await recipients(db, d), ALERT_TEXT(d), base);
      return n + 1;
    }, Promise.resolve(0));
    return sent;
  });
}

/** Job: alerts for every firm with tracked contracts. */
export async function dateAlertsJob(): Promise<void> {
  const firms = await query<{ id: string }>("SELECT id FROM organizations WHERE delete_after IS NULL");
  const base = process.env.APP_URL ?? "";
  await firms.reduce(async (prev, f) => {
    await prev;
    await sendDateAlerts(f.id, base);
  }, Promise.resolve());
}

export const ALERTS_EVERY_MS = DAY_MS;

/** Mark a date handled, or snooze its alert until a later day. */
export async function setAlert(db: Db, userId: string, termId: string, action: { done?: boolean; snoozeDays?: number }): Promise<void> {
  const t = await db.query<{ due_on: string; org_id: string }>("SELECT to_char(due_on, 'YYYY-MM-DD') AS due_on, org_id FROM contract_terms WHERE id = $1 AND due_on IS NOT NULL", [termId]);
  const term = t.rows[0];
  if (!term) throw notFound("Date");
  const days = Math.min(Math.max(Math.round(action.snoozeDays ?? 0), 0), SNOOZE_MAX_DAYS);
  const done = action.done === true;
  const lead = leadFor(Math.round((Date.parse(term.due_on) - Date.now()) / DAY_MS)) ?? LEAD_DAYS[LEAD_DAYS.length - 1];
  await db.query(
    `INSERT INTO date_alerts (org_id, term_id, days_before, due_on, done_at, done_by, snoozed_until)
     VALUES ($1, $2, $3, $4::date, CASE WHEN $5 THEN now() END, CASE WHEN $5 THEN $6::uuid END, CASE WHEN $7 > 0 THEN current_date + $7::int END)
     ON CONFLICT (term_id, days_before, due_on) DO UPDATE
       SET done_at = CASE WHEN $5 THEN now() ELSE NULL END, done_by = CASE WHEN $5 THEN $6::uuid ELSE NULL END,
           snoozed_until = CASE WHEN $7 > 0 THEN current_date + $7::int ELSE NULL END`,
    [term.org_id, termId, lead, term.due_on, done, userId, days],
  );
  if (!done) await db.query("UPDATE date_alerts SET done_at = NULL, done_by = NULL WHERE term_id = $1 AND due_on = $2::date", [termId, term.due_on]);
}

// ---------------------------------------------------------------------------
// Calendar link (iCal)
// ---------------------------------------------------------------------------

/** Make a new private calendar link. The old one stops working. */
export async function newCalendarLink(orgId: string, userId: string): Promise<string> {
  const token = crypto.randomBytes(TOKEN_BYTES).toString("base64url");
  await query(
    `INSERT INTO calendar_links (org_id, user_id, token_hash) VALUES ($1, $2, $3)
     ON CONFLICT (org_id, user_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, created_at = now()`,
    [orgId, userId, hashToken(token)],
  );
  return token;
}

export async function hasCalendarLink(orgId: string, userId: string): Promise<boolean> {
  const r = await query("SELECT 1 FROM calendar_links WHERE org_id = $1 AND user_id = $2", [orgId, userId]);
  return r.length > 0;
}

export async function removeCalendarLink(orgId: string, userId: string): Promise<void> {
  await query("DELETE FROM calendar_links WHERE org_id = $1 AND user_id = $2", [orgId, userId]);
}

// iCal text must escape backslashes, commas, semicolons and new lines.
const icsText = (s: string) => s.split("\\").join("\\\\").split(";").join("\\;").split(",").join("\\,").split("\r").join("").split("\n").join("\\n");
const icsDate = (iso: string) => iso.split("-").join("");
const icsStamp = (d: Date) => `${d.toISOString().split("-").join("").split(":").join("").slice(0, ISO_STAMP)}Z`;
const ISO_STAMP = 15;
const FOLD_AT = 74;

/** Long iCal lines are folded: a new line and a space every 74 characters. */
function fold(line: string): string {
  const parts = Array.from({ length: Math.ceil(line.length / FOLD_AT) || 1 }, (_, i) => line.slice(i * FOLD_AT, (i + 1) * FOLD_AT));
  return parts.join("\r\n ");
}

/** The dates as an iCal file: one all-day event per date. */
export function toIcs(dates: Upcoming[], base: string, now = new Date()): string {
  const events = dates.flatMap((d) => {
    const next = new Date(Date.parse(d.due_on ?? "") + DAY_MS).toISOString().slice(0, "YYYY-MM-DD".length);
    return [
      "BEGIN:VEVENT",
      `UID:${d.id}@whitlock`,
      `DTSTAMP:${icsStamp(now)}`,
      `DTSTART;VALUE=DATE:${icsDate(d.due_on ?? "")}`,
      `DTEND;VALUE=DATE:${icsDate(next)}`,
      `SUMMARY:${icsText(`${d.label}: ${d.filename}`)}`,
      `DESCRIPTION:${icsText([d.value, d.quote && `"${d.quote}"`, d.matter && `Matter: ${d.matter}`].filter(Boolean).join("\n"))}`,
      `URL:${base}/vault/${d.vault_id}/terms`,
      "END:VEVENT",
    ];
  });
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Whitlock//Contract dates//EN",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:Whitlock contract dates",
    ...events,
    "END:VCALENDAR",
  ]
    .map(fold)
    .join("\r\n");
}

/** The calendar for a link, or null when the link is wrong. Only dates the person can still see are in it. */
export async function calendarFor(token: string, base: string): Promise<string | null> {
  const r = await query<{ org_id: string; user_id: string }>(
    `SELECT l.org_id, l.user_id FROM calendar_links l JOIN memberships m ON m.org_id = l.org_id AND m.user_id = l.user_id WHERE l.token_hash = $1`,
    [hashToken(token)],
  );
  const link = r[0];
  if (!link) return null;
  const dates = await withOrg(link.org_id, (db) => upcomingDates(db, link.user_id, { days: CALENDAR_DAYS }));
  return toIcs(dates, base);
}
