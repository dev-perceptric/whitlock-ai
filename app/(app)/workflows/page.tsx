import Link from "next/link";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import type { WorkflowStep } from "@/lib/templates";

export const metadata = { title: "Workflows · Whitlock" };

export default async function WorkflowsPage() {
  const ctx = await requireOrgPage();
  const workflows = await withOrg(ctx.org.id, async (db) =>
    (
      await db.query<{ id: string; name: string; description: string; steps: WorkflowStep[]; runs: number }>(
        `SELECT w.id, w.name, w.description, w.steps, count(r.id)::int AS runs
           FROM workflows w LEFT JOIN workflow_runs r ON r.workflow_id = w.id
          GROUP BY w.id ORDER BY w.name`,
      )
    ).rows,
  );

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Workflows</h1>
          <div className="sub">Step-by-step legal tasks your firm runs again and again. Shared by everyone at your firm.</div>
        </div>
        <Link href="/workflows/new" className="btn">
          New workflow
        </Link>
      </div>
      {workflows.length === 0 ? (
        <div className="empty">No workflows yet.</div>
      ) : (
        <div className="list">
          {workflows.map((w) => (
            <div className="list-item" key={w.id}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Link href={`/workflows/${w.id}`} className="title">
                  {w.name}
                </Link>
                {w.description && <div className="muted small">{w.description}</div>}
              </div>
              <span className="badge">{w.steps.length} {w.steps.length === 1 ? "step" : "steps"}</span>
              <span className="muted small">{w.runs} {w.runs === 1 ? "run" : "runs"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
