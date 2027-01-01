import { notFound } from "next/navigation";
import { Circle, CircleCheck, Clock, FileText } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid } from "@/lib/db";
import { formatDate } from "@/lib/client";
import { getRun, isStalled } from "@/lib/workflows";
import { RunActions, RunStatus } from "@/components/RunActions";
import { Markdown } from "@/components/Markdown";
import { Refresher } from "@/components/Refresher";
import { Crumbs } from "@/components/Crumbs";
import { Meta, MetaItem } from "@/components/Meta";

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
        <Crumbs
          path={[
            { href: "/workflows", label: "Workflows" },
            ...(run.deleted ? [] : [{ href: `/workflows/${run.workflow_id}`, label: run.workflow_name }]),
          ]}
        />
        <span className="spacer" />
        <RunActions runId={run.id} state={state} title={`${run.workflow_name} - ${run.input_label}`} outputs={run.outputs} deleted={run.deleted} />
      </div>
      <div className="title-row">
        <h1 className="title">{run.workflow_name}</h1>
      </div>
      <Meta className="page-meta">
        <RunStatus status={state} />
        <MetaItem icon={FileText} label="Run on">
          {run.input_label}
        </MetaItem>
        <MetaItem icon={Clock} label="Started">
          {formatDate(run.created_at)}
        </MetaItem>
      </Meta>

      <div className="run-grid">
        <div>
          {run.error && <div className="alert error">{run.error}</div>}
          {state === "stalled" && <div className="alert error">This run stopped before it finished.{!run.deleted && " Click Retry to run it again."}</div>}
          {run.deleted && <div className="alert info">This workflow was deleted. Your run stays here, and it can&apos;t be run again.</div>}
          {live && <div className="alert info">This run keeps going if you close the page. Come back any time.</div>}
          {run.outputs.map((o, i) => (
            <div className="output-card" key={i} id={`step-${i + 1}`}>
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
        <aside className="card run-steps">
          <div className="rp-head">
            {state === "done" ? "In this run" : "Progress"}
            <span className="count">
              {done} of {run.steps.length} steps
            </span>
          </div>
          {run.steps.map((s, i) => (
            <div key={i} className={`progress-item ${i < done ? "done" : ""}`}>
              {i < done ? <CircleCheck size={15} /> : i === done && live ? <span className="spin" style={{ marginTop: 2 }} /> : <Circle size={15} />}
              {i < done ? <a href={`#step-${i + 1}`}>{s.title}</a> : <span>{s.title}</span>}
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
