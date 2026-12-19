import "server-only";
import { query, withOrg } from "./db";
import { emailConfigured, escapeHtml, sendEmail, type Email } from "./email";
import { billingEnabled } from "./billing";
import { firmProgress, STEP_TEXT, STEPS, type Step } from "./onboarding";

// Trial emails to a firm's owners and admins: day 1, day 7, and 2 days before the trial ends.
// Each goes out once. They say what the firm has not tried yet. Nothing is sent without Resend.

const DAY_MS = 86_400_000;
const DAY_ONE = 1;
const DAY_ONE_LAST = 5;
const DAY_SEVEN = 7;
const DAY_SEVEN_LAST = 11;
const ENDING_DAYS = 2;

export type TrialKind = "day1" | "day7" | "ending";

/** What to mark sent with each email. */
const MARK_SENT: Record<TrialKind, TrialKind[]> = { day1: ["day1"], day7: ["day1", "day7"], ending: ["day1", "day7", "ending"] };

type Firm = { id: string; name: string; created_at: Date; billing_status: string; trial_ends_at: Date };

/** Which email is due for this firm now, before checking what was already sent. */
export function dueKinds(firm: Firm, now: number, billing: boolean): TrialKind[] {
  const age = (now - new Date(firm.created_at).getTime()) / DAY_MS;
  const left = (new Date(firm.trial_ends_at).getTime() - now) / DAY_MS;
  const ending = billing && firm.billing_status === "trialing" && left > 0 && left <= ENDING_DAYS;
  const kinds: [TrialKind, boolean][] = [
    ["ending", ending],
    ["day7", age >= DAY_SEVEN && age < DAY_SEVEN_LAST],
    ["day1", age >= DAY_ONE && age < DAY_ONE_LAST],
  ];
  return kinds.filter(([, due]) => due).map(([k]) => k);
}

/** The email for one firm. `done` says which parts the firm has tried. */
export function trialEmail(kind: TrialKind, firmName: string, done: Record<Step, boolean>, base: string, daysLeft: number): Omit<Email, "to"> {
  const todo = STEPS.filter((s) => !done[s]);
  const tried = STEPS.length - todo.length;
  const heads: Record<TrialKind, { subject: string; lead: string }> = {
    day1: {
      subject: `Welcome to Whitlock, ${firmName}`,
      lead: "Your firm is set up. The sample Vault shows a finished review table and a thread with citations. Here is what to try next with your own files:",
    },
    day7: {
      subject: "One week with Whitlock",
      lead: `Your firm has tried ${tried} of ${STEPS.length} main parts of Whitlock. These are still waiting:`,
    },
    ending: {
      subject: `Your Whitlock trial ends in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`,
      lead: "Choose a plan to keep working. Files stay readable after the trial, but uploads and questions stop.",
    },
  };
  const head = heads[kind];
  const list = kind === "ending" ? [] : todo.map((s) => ({ text: STEP_TEXT[s].title, url: `${base}${STEP_TEXT[s].href}` }));
  const allDone = kind !== "ending" && !list.length;
  const close = kind === "ending" ? { text: "Choose a plan", url: `${base}/settings#billing` } : { text: "Open Whitlock", url: `${base}/chat` };
  const lead = allDone ? "Your firm has already tried every main part of Whitlock. Nice work." : head.lead;
  const text = [lead, "", ...list.map((l) => `- ${l.text}: ${l.url}`), "", `${close.text}: ${close.url}`].join("\n");
  const html = [
    `<p>${escapeHtml(lead)}</p>`,
    list.length ? `<ul>${list.map((l) => `<li><a href="${escapeHtml(l.url)}">${escapeHtml(l.text)}</a></li>`).join("")}</ul>` : "",
    `<p><a href="${escapeHtml(close.url)}">${escapeHtml(close.text)}</a></p>`,
  ].join("");
  return { subject: head.subject, text, html };
}

/** Send the trial emails that are due. Returns how many firms got one. */
export async function sendTrialEmails(now = Date.now()): Promise<number> {
  if (!emailConfigured()) return 0;
  const raw = process.env.APP_URL || "http://localhost:3000";
  const base = raw.endsWith("/") ? raw.slice(0, -1) : raw;
  const firms = await query<Firm & { sent: string[] }>(
    `SELECT o.id, o.name, o.created_at, o.billing_status, o.trial_ends_at,
            COALESCE(array_agg(t.kind) FILTER (WHERE t.kind IS NOT NULL), '{}') AS sent
       FROM organizations o LEFT JOIN trial_emails t ON t.org_id = o.id
      WHERE o.delete_after IS NULL AND o.billing_status = 'trialing'
      GROUP BY o.id`,
  );
  const results = await Promise.all(
    firms.map(async (f) => {
      const kind = dueKinds(f, now, billingEnabled()).find((k) => !f.sent.includes(k));
      if (!kind) return false;
      return sendOne(f, kind, base, now);
    }),
  );
  return results.filter(Boolean).length;
}

async function sendOne(firm: Firm, kind: TrialKind, base: string, now: number): Promise<boolean> {
  const done = await withOrg(firm.id, (db) => firmProgress(db, firm.id));
  const admins = await query<{ email: string }>(
    "SELECT u.email FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = $1 AND m.role IN ('owner', 'admin')",
    [firm.id],
  );
  const daysLeft = Math.max(1, Math.ceil((new Date(firm.trial_ends_at).getTime() - now) / DAY_MS));
  const email = trialEmail(kind, firm.name, done, base, daysLeft);
  const sent = await Promise.all(admins.map((a) => sendEmail({ ...email, to: a.email })));
  if (!sent.some(Boolean)) return false;
  // Earlier emails that were skipped are marked sent too, so a late day-1 email never follows day 7.
  await query(
    "INSERT INTO trial_emails (org_id, kind) SELECT $1, k FROM unnest($2::text[]) AS k ON CONFLICT DO NOTHING",
    [firm.id, MARK_SENT[kind]],
  );
  return true;
}
