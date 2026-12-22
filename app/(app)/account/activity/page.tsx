import { requireOrgPage } from "@/lib/auth";
import { myActivity } from "@/lib/usage-report";
import { ActivityTable } from "@/components/ActivityTable";
import { Crumbs } from "@/components/Crumbs";

export const metadata = { title: "My activity · Whitlock" };

const count = (n: number) => n.toLocaleString("en-US");

export default async function ActivityPage() {
  const ctx = await requireOrgPage();
  const { events, months } = await myActivity(ctx.org.id, ctx.user.id);
  const monthName = (m: string) => new Date(`${m}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="page">
      <div className="topbar">
        <Crumbs path={[{ href: "/account", label: "Account" }]} />
      </div>
      <div className="title-row">
        <h1 className="title">My activity</h1>
      </div>
      <p className="lede">What you&apos;ve done at {ctx.org.name}. It can help when you fill in your time sheet.</p>
      {months.length > 0 && (
        <div className="month-strip" data-testid="my-use" aria-label="Your AI use by month" role="group">
          {months.map((m) => (
            <div className="stat" key={m.month}>
              <div className="stat-label">{monthName(m.month)}</div>
              <div className="stat-value">{count(m.calls)}</div>
              <div className="stat-label">
                {m.calls === 1 ? "AI request" : "AI requests"} · {count(m.tokens)} tokens
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="muted small">Times are in UTC.</p>
      <ActivityTable events={events} testId="my-events" />
    </div>
  );
}
