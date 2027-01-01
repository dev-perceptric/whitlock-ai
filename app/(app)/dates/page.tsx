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
import { CalendarLink, RegWatchCard } from "@/components/ContractTracking";
import { DeadlineList } from "@/components/DeadlineList";

const DAYS_SHOWN = 365;

export default async function DatesPage() {
  const ctx = await requireOrgPage();
  const { dates, watches, emails, cases, requests } = await withOrg(ctx.org.id, async (db) => ({
    dates: await upcomingDates(db, ctx.user.id, { days: DAYS_SHOWN }),
    watches: await listWatches(db, ctx.user.id),
    cases: await matterDeadlines(db, ctx.user.id, DAYS_SHOWN),
    requests: await requestDeadlines(db, ctx.user.id, DAYS_SHOWN),
    emails: await inboxDeadlines(db, ctx.user.id, DAYS_SHOWN),
  }));
  const calendar = await hasCalendarLink(ctx.org.id, ctx.user.id);
  const none = !dates.length && !cases.length && !requests.length && !emails.length;
  return (
    <div className="page">
      <div className="title-row">
        <h1 className="title">Key dates</h1>
      </div>
      <p className="lede">The next 12 months from your matters, signed contracts and email.</p>
      {none ? (
        <EmptyState
          figure="calendar"
          title="No dates yet"
          action={
            <Link className="btn" href="/vault">
              Go to Vaults
            </Link>
          }
        >
          Open a Vault of signed contracts and choose Track signed contracts from its menu.
        </EmptyState>
      ) : (
        <DeadlineList cases={cases} requests={requests} dates={dates} emails={JSON.parse(JSON.stringify(emails))} />
      )}
      <div className="date-cards">
        <CalendarLink on={calendar} />
        <RegWatchCard watches={watches} />
      </div>
    </div>
  );
}
