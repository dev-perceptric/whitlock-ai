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
      <div className="crumbs">
        <Link href="/settings">Settings</Link> /
      </div>
      <div className="page-head">
        <div>
          <h1>Audit log</h1>
          <div className="sub">The last 200 actions at {ctx.org.name}.</div>
        </div>
      </div>
      <div className="list">
        {events.map((e) => (
          <div className="list-item" key={e.id}>
            <span className="muted small" style={{ width: 170 }}>
              {formatDate(e.created_at)}
            </span>
            <span style={{ width: 160 }}>{e.user_name ?? "—"}</span>
            <code>{e.action}</code>
            <span className="muted" style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {e.target}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
