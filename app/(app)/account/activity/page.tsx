import Link from "next/link";
import { requireOrgPage } from "@/lib/auth";
import { formatDate } from "@/lib/client";
import { myActivity, plainAction } from "@/lib/usage-report";

export const metadata = { title: "My activity · Whitlock" };

export default async function ActivityPage() {
  const ctx = await requireOrgPage();
  const { events, months } = await myActivity(ctx.org.id, ctx.user.id);
  const monthName = (m: string) => new Date(`${m}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="page narrow">
      <div className="topbar">
        <div className="crumb">
          <Link href="/account">Account</Link> <span>/</span> <span className="here">My activity</span>
        </div>
      </div>
      <div className="title-row">
        <h1 className="title">My activity</h1>
      </div>
      <p className="lede">What you&apos;ve done at {ctx.org.name}. It can help when you fill in your time sheet.</p>
      <div className="card" data-testid="my-use">
        <h2>Your AI use</h2>
        {months.length === 0 ? (
          <p className="muted">You haven&apos;t used the AI yet.</p>
        ) : (
          <table className="dtable">
            <thead>
              <tr>
                <th>Month</th>
                <th className="num">Requests</th>
                <th className="num">AI tokens</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month}>
                  <td>{monthName(m.month)}</td>
                  <td className="num">{m.calls.toLocaleString("en-US")}</td>
                  <td className="num">{m.tokens.toLocaleString("en-US")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="card" data-testid="my-events">
        <h2>Recent work</h2>
        <table className="dtable">
          <thead>
            <tr>
              <th>When</th>
              <th>What</th>
              <th>Where</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <td className="dim">{formatDate(e.created_at)}</td>
                <td>{plainAction(e.action)}</td>
                <td className="dim audit-target">{e.target}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
