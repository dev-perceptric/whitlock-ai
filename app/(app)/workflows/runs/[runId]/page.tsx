import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, withOrg } from "@/lib/db";
import { formatDate } from "@/lib/client";
import type { StepOutput } from "@/lib/workflows";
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
      steps_total: number;
    }>(
      `SELECT r.id, r.workflow_id, w.name AS workflow_name, r.status, r.input_label, r.outputs, r.error, r.created_at,
              jsonb_array_length(w.steps) AS steps_total
         FROM workflow_runs r JOIN workflows w ON w.id = r.workflow_id
        WHERE r.id = $1`,
      [runId],
    );
    return r.rows[0] ?? null;
  });
  if (!run) notFound();

  return (
    <div className="page">
      {run.status === "running" && <Refresher />}
      <div className="crumbs">
        <Link href="/workflows">Workflows</Link> / <Link href={`/workflows/${run.workflow_id}`}>{run.workflow_name}</Link> /
      </div>
      <div className="page-head">
        <div>
          <h1>{run.workflow_name}</h1>
          <div className="sub">
            {run.input_label} · {formatDate(run.created_at)}
          </div>
        </div>
        <span className={`badge ${run.status === "done" ? "green" : run.status === "failed" ? "red" : "amber"}`}>{run.status}</span>
      </div>
      {run.error && <div className="alert error">{run.error}</div>}
      {run.status === "running" && (
        <div className="alert info">
          Running step {Math.min(run.outputs.length + 1, run.steps_total)} of {run.steps_total}...
        </div>
      )}
      {run.outputs.map((o, i) => (
        <div className="card" key={i}>
          <div className="row" style={{ marginBottom: 12 }}>
            <span className="step-num">{i + 1}</span>
            <h2>{o.title}</h2>
          </div>
          <div className="output">
            <Markdown text={o.output} />
          </div>
        </div>
      ))}
      <p className="muted small" style={{ marginTop: 16 }}>
        AI output can be wrong. A lawyer should review it before it is used or sent.
      </p>
    </div>
  );
}
