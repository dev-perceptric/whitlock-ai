import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, CircleCheck, Circle } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, withOrg } from "@/lib/db";
import { formatDate } from "@/lib/client";
import type { StepOutput } from "@/lib/workflows";
import type { WorkflowStep } from "@/lib/templates";
import { Markdown } from "@/components/Markdown";
import { Refresher } from "@/components/Refresher";

export default async function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const ctx = await requireOrgPage();
  if (!isUuid(runId)) notFound();
  const run = await withOrg(ctx.org.id, async (db) => {
    const r = await db.query<{
      id: string;
      workflow_id: string;
      workflow_name: string;
      status: string;
      input_label: string;
      outputs: StepOutput[];
      error: string | null;
      created_at: Date;
      steps: WorkflowStep[];
    }>(
      `SELECT r.id, r.workflow_id, w.name AS workflow_name, r.status, r.input_label, r.outputs, r.error, r.created_at, w.steps
         FROM workflow_runs r JOIN workflows w ON w.id = r.workflow_id
        WHERE r.id = $1`,
      [runId],
    );
    return r.rows[0] ?? null;
  });
  if (!run) notFound();
  const done = run.outputs.length;

  return (
    <div className="page">
      {run.status === "running" && <Refresher />}
      <div className="topbar">
        <div className="crumb">
          <Link href={`/workflows/${run.workflow_id}`} className="back" aria-label="Back">
            <ArrowLeft size={17} />
          </Link>
          <Link href="/workflows">Workflows</Link>
          <ChevronRight size={14} />
          <Link href={`/workflows/${run.workflow_id}`}>{run.workflow_name}</Link>
          <ChevronRight size={14} />
          <span className="here">Run</span>
        </div>
        <span className="spacer" />
        <span className={`pill ${run.status === "done" ? "green" : run.status === "failed" ? "red" : "amber"}`}>{run.status}</span>
      </div>
      <div className="title-row">
        <h1 className="title">{run.workflow_name}</h1>
      </div>
      <p className="lede">
        {run.input_label} · {formatDate(run.created_at)}
      </p>

      <div className="run-grid">
        <div>
          {run.error && <div className="alert error">{run.error}</div>}
          {run.outputs.map((o, i) => (
            <div className="output-card" key={i}>
              <div className="oh">
                <span className="node-ic purple" style={{ width: 22, height: 22, fontSize: 12 }}>
                  {i + 1}
                </span>
                {o.title}
              </div>
              <div className="ob">
                <Markdown text={o.output} />
              </div>
            </div>
          ))}
          {run.status === "running" && (
            <div className="output-card">
              <div className="oh">
                <span className="spin" /> {run.steps[done]?.title ?? "Working"}
              </div>
              <div className="ob muted">Working on this step...</div>
            </div>
          )}
          <p className="muted small">AI output can be wrong. A lawyer should review it before it is used or sent.</p>
        </div>
        <aside className="card" style={{ position: "sticky", top: 20 }}>
          <div className="rp-head">
            Progress
            <span className="count">
              {done} of {run.steps.length} steps
            </span>
          </div>
          {run.steps.map((s, i) => (
            <div key={i} className={`progress-item ${i < done ? "done" : ""}`}>
              {i < done ? <CircleCheck size={15} /> : i === done && run.status === "running" ? <span className="spin" style={{ marginTop: 2 }} /> : <Circle size={15} />}
              <span>{s.title}</span>
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
