import Link from "next/link";
import { Plus, Workflow } from "lucide-react";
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
      <div className="topbar">
        <span className="spacer" />
        <Link href="/workflows/new" className="btn">
          <Plus size={16} /> New workflow
        </Link>
      </div>
      <div className="title-row">
        <h1 className="title">Workflows</h1>
      </div>
      <p className="lede">Step-by-step legal tasks your firm runs again and again. Shared by everyone at your firm.</p>
      <div className="cards">
        <Link href="/workflows/new" className="tile new">
          <Plus size={20} />
          New workflow
        </Link>
        {workflows.map((w) => (
          <Link key={w.id} href={`/workflows/${w.id}`} className="tile">
            <div className="tile-thumb" style={{ flexDirection: "column", gap: 6 }}>
              {w.steps.slice(0, 3).map((s, i) => (
                <span key={i} className="pill" style={{ background: "#fff", maxWidth: "80%", overflow: "hidden" }}>
                  <span className="dot" style={{ background: ["#2b5fd9", "#7c4dda", "#d4761c"][i] }} />
                  <span className="ellipsis">{s.title}</span>
                </span>
              ))}
            </div>
            <div className="tile-body">
              <div className="tile-title">{w.name}</div>
              <div className="tile-meta">
                <Workflow size={12} style={{ verticalAlign: -2 }} /> {w.steps.length} {w.steps.length === 1 ? "step" : "steps"} · {w.runs}{" "}
                {w.runs === 1 ? "run" : "runs"}
              </div>
              <div className="tile-desc">{w.description}</div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
