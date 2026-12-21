import Link from "next/link";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { money } from "@/lib/ai";
import { listMatters } from "@/lib/matters";
import { prettyDate } from "@/lib/when";
import { MatterForm } from "@/components/MatterTools";
import { statusLabel } from "@/lib/matter-status";
import { Crumbs } from "@/components/Crumbs";
import { Icon } from "@/components/Icon";

const STATUS_TAG: Record<string, string> = { intake: "", records: "amber", drafting: "blue", sent: "yellow", settled: "green", closed: "" };

function daysUntil(date: string): number {
  const today = new Date();
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86_400_000);
}

export default async function MattersPage() {
  const ctx = await requireOrgPage();
  const matters = await withOrg(ctx.org.id, (db) => listMatters(db));
  const open = matters.filter((m) => m.status !== "settled" && m.status !== "closed");
  const specials = matters.reduce((n, m) => n + Number(m.specials), 0);
  const soon = open.filter((m) => m.sol_date && daysUntil(m.sol_date) < 180).length;

  return (
    <div className="page">
      <Crumbs items={[{ label: "Matters", icon: "folder" }]} />
      <span className="page-icon">
        <Icon name="folder" size={44} />
      </span>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>Matters</h1>
          <div className="sub">Each case gets its own records, a medical chronology with page citations, and a demand letter.</div>
        </div>
        <a className="btn" href="#new">
          <Icon name="plus" />
          New matter
        </a>
      </div>

      <div className="metrics">
        <span className="metric">
          <Icon name="scale" size={17} />
          <b>{open.length}</b> open {open.length === 1 ? "case" : "cases"}
        </span>
        <span className="metric">
          <Icon name="dollar" size={17} />
          <b>${money(specials)}</b> in specials found
        </span>
        <span className={`metric ${soon ? "warn" : ""}`}>
          <Icon name="clock" size={17} />
          <b>{soon}</b> with a deadline inside 180 days
        </span>
      </div>

      {matters.length > 0 ? (
        <div className="table-scroll" style={{ marginTop: 18 }}>
          <table className="grid" style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th><span className="th"><Icon name="scale" size={14} />Case</span></th>
                <th><span className="th"><Icon name="status" size={14} />Status</span></th>
                <th><span className="th"><Icon name="calendar" size={14} />Date of loss</span></th>
                <th><span className="th"><Icon name="clock" size={14} />Deadline</span></th>
                <th className="num">Documents</th>
                <th className="num">Specials</th>
              </tr>
            </thead>
            <tbody>
              {matters.map((m) => {
                const left = m.sol_date ? daysUntil(m.sol_date) : null;
                return (
                  <tr key={m.id}>
                    <td>
                      <Link href={`/matters/${m.id}`} style={{ fontWeight: 500, color: "var(--ink)" }}>
                        {m.title}
                      </Link>
                      <div className="muted small">{m.client_name}</div>
                    </td>
                    <td>
                      <span className={`badge ${STATUS_TAG[m.status] ?? ""}`}>{statusLabel(m.status)}</span>
                    </td>
                    <td className="nowrap tnum">{m.incident_date ? prettyDate(m.incident_date) : <span className="muted">Empty</span>}</td>
                    <td className="nowrap">
                      {left === null ? (
                        <span className="muted">Not set</span>
                      ) : (
                        <span className={`badge ${left < 90 ? "red" : left < 180 ? "amber" : "green"}`}>{left < 0 ? "Passed" : `${left} days`}</span>
                      )}
                    </td>
                    <td className="num">{m.doc_count}</td>
                    <td className="num">${money(Number(m.specials))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty" style={{ marginTop: 18 }}>
          No matters yet. Create your first one below, then upload the client&apos;s medical records and bills.
        </div>
      )}

      <section id="new" style={{ marginTop: 40, scrollMarginTop: 20 }}>
        <h2 className="section-title">
          <Icon name="plus" size={17} />
          New matter
        </h2>
        <p className="muted small">Only the case and client names are needed now. You can fill in the rest as you learn it.</p>
        <div className="card">
          <MatterForm />
        </div>
      </section>
    </div>
  );
}
