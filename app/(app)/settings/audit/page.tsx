import Link from "next/link";
import { notFound } from "next/navigation";
import { isAdmin, requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { formatDate } from "@/lib/client";

export const metadata = { title: "Audit log · Whitlock" };

export default async function AuditPage() {
  const ctx = await requireOrgPage();
  if (!isAdmin(ctx.role)) notFound();
  const events = await withOrg(ctx.org.id, async (db) =>
    (
      await db.query<{ id: string; action: string; target: string; created_at: Date; user_name: string | null }>(
        `SELECT e.id, e.action, e.target, e.created_at, u.name AS user_name
           FROM audit_events e LEFT JOIN users u ON u.id = e.user_id
          ORDER BY e.created_at DESC, e.id DESC LIMIT 200`,
      )
    ).rows,
  );
  return (
    <div className="page">
      <div className="topbar">
        <div className="crumb">
          <Link href="/settings">Settings</Link> <span>/</span> <span className="here">Audit log</span>
        </div>
      </div>
      <div className="title-row">
        <h1 className="title">Audit log</h1>
      </div>
      <p className="lede">The last 200 actions at {ctx.org.name}.</p>
      <table className="dtable">
        <thead>
          <tr>
            <th>When</th>
            <th>Who</th>
            <th>Action</th>
            <th>Target</th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id}>
              <td className="dim">{formatDate(e.created_at)}</td>
              <td>{e.user_name ?? "—"}</td>
              <td>
                <code>{e.action}</code>
              </td>
              <td className="dim" style={{ maxWidth: 380, overflow: "hidden", textOverflow: "ellipsis" }}>
                {e.target}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
