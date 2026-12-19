import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, CircleCheck, Circle } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid } from "@/lib/db";
import { formatDate } from "@/lib/client";
import { getRun, isStalled } from "@/lib/workflows";
import { RunActions, RunStatus } from "@/components/RunActions";
import { Markdown } from "@/components/Markdown";
import { Refresher } from "@/components/Refresher";

export default async function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const ctx = await requireOrgPage();
  if (!isUuid(runId)) notFound();
  const run = await getRun(ctx.org.id, ctx.user.id, runId);
  if (!run) notFound();
  const done = run.outputs.length;
  const state = isStalled(run, Date.now()) ? "stalled" : run.status;
  const live = state === "running";

  return (
    <div className="page">
      {live && <Refresher />}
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
        <RunActions runId={run.id} state={state} title={`${run.workflow_name} - ${run.input_label}`} outputs={run.outputs} />
        <RunStatus status={state} />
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
          {state === "stalled" && <div className="alert error">This run stopped before it finished. Click Retry to run it again.</div>}
          {live && <div className="alert info">This run keeps going if you close the page. Come back any time.</div>}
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
          {live && (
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
              {i < done ? <CircleCheck size={15} /> : i === done && live ? <span className="spin" style={{ marginTop: 2 }} /> : <Circle size={15} />}
              <span>{s.title}</span>
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
