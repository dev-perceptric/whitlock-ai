import Link from "next/link";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { money } from "@/lib/ai";
import { listMatters } from "@/lib/matters";
import { MatterForm, statusLabel } from "@/components/MatterTools";
import { Icon } from "@/components/Icon";

export default async function MattersPage() {
  const ctx = await requireOrgPage();
  const matters = await withOrg(ctx.org.id, (db) => listMatters(db));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Matters</h1>
          <div className="sub">Each personal injury case gets its own records, a medical chronology with page citations, and a demand letter.</div>
        </div>
      </div>

      {matters.length > 0 ? (
        <table className="grid" style={{ marginBottom: 24 }}>
          <thead>
            <tr>
              <th>Case</th>
              <th>Status</th>
              <th>Date of loss</th>
              <th className="num">Documents</th>
              <th className="num">Facts</th>
              <th className="num">Specials</th>
            </tr>
          </thead>
          <tbody>
            {matters.map((m) => (
              <tr key={m.id}>
                <td>
                  <Link href={`/matters/${m.id}`} className="title" style={{ fontWeight: 500 }}>
                    {m.title}
                  </Link>
                  <div className="muted small">{m.client_name}</div>
                </td>
                <td>
                  <span className="badge">{statusLabel(m.status)}</span>
                </td>
                <td className="nowrap">{m.incident_date ?? "—"}</td>
                <td className="num">{m.doc_count}</td>
                <td className="num">{m.fact_count}</td>
                <td className="num">${money(Number(m.specials))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="empty" style={{ marginBottom: 24 }}>
          <Icon name="briefcase" size={22} />
          <div style={{ marginTop: 6 }}>No matters yet. Create your first one below, then upload the client&apos;s medical records and bills.</div>
        </div>
      )}

      <div className="card">
        <h2 style={{ marginBottom: 4 }}>New matter</h2>
        <p className="muted small">Only the case and client names are needed now. You can fill in the rest as you learn it.</p>
        <MatterForm />
      </div>
    </div>
  );
}
