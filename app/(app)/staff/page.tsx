import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { isStaff, productNumbers } from "@/lib/numbers";
import { marketCounts } from "@/lib/market";
import { StaffMarket } from "@/components/StaffMarket";

export const metadata = { title: "Product numbers · Whitlock" };

const PERCENT = 100;

/** For the Whitlock team only (STAFF_EMAILS). Everyone else gets a 404. */
export default async function StaffNumbers() {
  const ctx = await requireOrgPage();
  if (!isStaff(ctx.user.email)) notFound();
  const [n, counts] = await Promise.all([productNumbers(), marketCounts()]);
  const rate = n.trialToPaid.decided ? Math.round((n.trialToPaid.paid / n.trialToPaid.decided) * PERCENT) : 0;
  const peak = Math.max(1, ...n.signupsByWeek.map((w) => w.firms));
  return (
    <div className="page" data-testid="staff-numbers">
      <div className="topbar" />
      <div className="title-row">
        <h1 className="title">Product numbers</h1>
      </div>
      <p className="lede">Counts across every firm. No client text is shown here.</p>
      <div className="stat-row">
        <Stat label="Firms" value={n.firms} id="firms" />
        <Stat label="People" value={n.people} id="people" />
        <Stat label="Active people, 7 days" value={n.activePeople.week} id="wap" />
        <Stat label="Active people, 28 days" value={n.activePeople.month} id="map" />
        <Stat label="Trial to paid" value={`${rate}%`} id="rate" note={`${n.trialToPaid.paid} paid of ${n.trialToPaid.decided} firms past trial or paid`} />
      </div>

      <div className="card">
        <h2>Signups by week</h2>
        <div className="bars" data-testid="signups">
          {n.signupsByWeek.map((w) => (
            <div key={w.week} className="bar-col" title={`${w.firms} firms in the week of ${w.week}`}>
              <span className="num">{w.firms}</span>
              <span className="bar" style={{ height: `${(w.firms / peak) * PERCENT}%` }} />
              <span className="lbl">{w.week.slice(5)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>Billing status</h2>
        <div className="row" data-testid="billing-counts">
          {Object.entries(n.billing).map(([status, count]) => (
            <span key={status} className="chip">
              {status}: {count}
            </span>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>Feature use, last 30 days</h2>
        <table className="dtable" data-testid="features">
          <thead>
            <tr>
              <th>Feature</th>
              <th className="num">Firms using it</th>
              <th className="num">Events</th>
            </tr>
          </thead>
          <tbody>
            {n.features.map((f) => (
              <tr key={f.feature}>
                <td>{f.feature}</td>
                <td className="num">{f.firms}</td>
                <td className="num">{f.events}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <StaffMarket counts={counts} />
    </div>
  );
}

function Stat({ label, value, id, note }: { label: string; value: number | string; id: string; note?: string }) {
  return (
    <div className="stat" data-testid={`stat-${id}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {note && <div className="small muted">{note}</div>}
    </div>
  );
}
