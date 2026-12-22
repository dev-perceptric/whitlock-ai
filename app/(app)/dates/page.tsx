import Link from "next/link";
import { requireOrgPage } from "@/lib/auth";
import { upcomingDates } from "@/lib/contract-terms";
import { hasCalendarLink } from "@/lib/date-alerts";
import { withOrg } from "@/lib/db";
import { matterDeadlines } from "@/lib/matter-deadlines";
import { requestDeadlines } from "@/lib/request-alerts";
import { inboxDeadlines } from "@/lib/inbox-triage";
import { listWatches } from "@/lib/reg-watch";
import { EmptyState } from "@/components/EmptyState";
import { CalendarLink, DatesList, RegWatchCard } from "@/components/ContractTracking";
import { EmailDeadlines } from "@/components/InboxTriage";
import { CaseDeadlines, RequestsDue } from "@/components/InjuryCase";

const DAYS_SHOWN = 365;

export default async function DatesPage() {
  const ctx = await requireOrgPage();
  const { dates, watches, fromEmail, deadlines, replies } = await withOrg(ctx.org.id, async (db) => ({
    dates: await upcomingDates(db, ctx.user.id, { days: DAYS_SHOWN }),
    watches: await listWatches(db),
    deadlines: await matterDeadlines(db, ctx.user.id, DAYS_SHOWN),
    replies: await requestDeadlines(db, ctx.user.id, DAYS_SHOWN),
    fromEmail: await inboxDeadlines(db, ctx.user.id, DAYS_SHOWN),
  }));
  const calendar = await hasCalendarLink(ctx.org.id, ctx.user.id);
  const open = [...dates, ...deadlines].filter((d) => !d.done);
  const done = dates.length + deadlines.length - open.length;
  return (
    <div className="page">
      <div className="title-row">
        <h1 className="title">Key dates</h1>
        <span className="title-meta">
          {open.length + replies.length} coming up in the next year · {done} done
        </span>
      </div>
      <p className="lede">Renewals, notice deadlines, payments and end dates from signed contracts in tracked Vaults. Turn on tracking from a Vault&apos;s top bar.</p>
      <CaseDeadlines items={deadlines} />
      <RequestsDue items={replies} />
      <div className="date-cards">
        <div className="card">
          {dates.length ? (
            <>
              <h2>Coming up</h2>
              <DatesList dates={dates} />
            </>
          ) : (
            <EmptyState
              figure="calendar"
              title="Coming up"
              action={
                <Link className="btn secondary" href="/vault">
                  Go to Vaults
                </Link>
              }
            >
              No dates yet. Open a Vault of signed contracts and choose Track signed contracts.
            </EmptyState>
          )}
        </div>
        <EmailDeadlines items={JSON.parse(JSON.stringify(fromEmail))} />
        <CalendarLink on={calendar} />
        <RegWatchCard watches={watches} />
      </div>
    </div>
  );
}
