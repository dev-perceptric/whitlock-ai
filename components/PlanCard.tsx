"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, CircleCheck, CircleX, FileText, ListChecks, Pause, Play, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { Markdown } from "./Markdown";

export type PlanStep = { title: string; detail: string; action: string; status: "todo" | "running" | "done" | "failed"; output: string; tokens: number };
export type PlanStatus = "draft" | "queued" | "running" | "stopping" | "stopped" | "done" | "failed";
export type PlanData = {
  id: string;
  chat_id: string;
  message_id: string | null;
  kind: "custom" | "dd_memo";
  question: string;
  steps: PlanStep[];
  status: PlanStatus;
  current: number;
  notes: { files: string[]; facts: { step: number; text: string }[]; questions: string[] };
  speed: "fast" | "standard";
  tokens: string | number;
  table_id: string | null;
  memo_id: string | null;
  error: string | null;
};
export type UsageNow = { tokens: number; limit: number };

const MAX_STEPS = 10;
const ICON = 15;
const ICON_SMALL = 13;
const UP = -1;
const DOWN = 1;

export const planActive = (s: PlanStatus) => s === "queued" || s === "running" || s === "stopping";

const STATUS_TEXT: Record<PlanStatus, string> = {
  draft: "Waiting for your approval",
  queued: "Starting",
  running: "Running",
  stopping: "Stopping after this step",
  stopped: "Stopped",
  done: "Done",
  failed: "Stopped by an error",
};

const STATUS_TONE: Partial<Record<PlanStatus, string>> = { done: "green", failed: "red" };

function move<TItem>(items: TItem[], i: number, by: number): TItem[] {
  const j = i + by;
  if (j < 0 || j >= items.length) return items;
  const swap: Record<number, TItem> = { [i]: items[j], [j]: items[i] };
  return items.map((x, k) => (k in swap ? swap[k] : x));
}

/** A plan in the thread: editable before approval, then a live step list. */
export function PlanCard({ plan, canEdit, vaultId, onChange }: { plan: PlanData; canEdit: boolean; vaultId: string | null; onChange: (p: PlanData) => void }) {
  const [steps, setSteps] = useState(plan.steps.map((s) => ({ title: s.title, detail: s.detail, action: s.action })));
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<number | null>(null);

  async function act(name: string, path: string, body?: unknown) {
    setBusy(name);
    setError("");
    try {
      const r = await api<{ plan: PlanData }>(`/api/plans/${plan.id}${path}`, { body: body ?? {} });
      onChange(r.plan);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  const edit = (i: number, patch: Partial<(typeof steps)[number]>) => setSteps((all) => all.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const draft = plan.status === "draft";
  const ready = steps.length > 0 && steps.every((s) => s.title.trim());

  return (
    <div className="plan-card" data-testid="plan-card" data-status={plan.status}>
      <div className="plan-head">
        <ListChecks size={ICON} />
        <strong>{plan.kind === "dd_memo" ? "Due diligence memo plan" : "Plan"}</strong>
        <span className={`pill ${STATUS_TONE[plan.status] ?? ""}`} data-testid="plan-status">
          {STATUS_TEXT[plan.status]}
        </span>
        {!draft && (
          <span className="muted small">
            {Math.min(plan.current, plan.steps.length)} of {plan.steps.length} steps
          </span>
        )}
        {plan.speed === "fast" && <span className="pill">Fast</span>}
      </div>

      {draft && canEdit ? (
        <>
          <p className="muted small">Nothing runs until you approve. Change, add, remove or reorder steps first.</p>
          <ol className="plan-edit">
            {steps.map((s, i) => (
              <li key={i}>
                <div className="plan-edit-row">
                  <span className="plan-n">{i + 1}</span>
                  <div className="grow">
                    <input aria-label={`Step ${i + 1} title`} value={s.title} maxLength={200} onChange={(e) => edit(i, { title: e.target.value })} />
                    <textarea aria-label={`Step ${i + 1} detail`} value={s.detail} rows={2} maxLength={1000} onChange={(e) => edit(i, { detail: e.target.value })} />
                  </div>
                  <div className="plan-edit-tools">
                    <button className="icon-btn" aria-label={`Move step ${i + 1} up`} onClick={() => setSteps((a) => move(a, i, UP))} disabled={i === 0}>
                      <ArrowUp size={ICON_SMALL} />
                    </button>
                    <button className="icon-btn" aria-label={`Move step ${i + 1} down`} onClick={() => setSteps((a) => move(a, i, DOWN))} disabled={i === steps.length - 1}>
                      <ArrowDown size={ICON_SMALL} />
                    </button>
                    <button className="icon-btn" aria-label={`Remove step ${i + 1}`} onClick={() => setSteps((a) => a.filter((_, k) => k !== i))} disabled={steps.length === 1}>
                      <Trash2 size={ICON_SMALL} />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <div className="row">
            <button className="btn ghost sm" onClick={() => setSteps((a) => [...a, { title: "", detail: "", action: "agent" }])} disabled={steps.length >= MAX_STEPS}>
              <Plus size={ICON_SMALL} /> Add a step
            </button>
            <span className="spacer" />
            <button className="btn" onClick={() => act("approve", "/approve", { steps })} disabled={!ready || !!busy}>
              <Play size={ICON_SMALL} /> {busy === "approve" ? "Starting..." : "Approve and run"}
            </button>
          </div>
          <div className="muted small">The last step writes the answer. It runs in the background, so you can close this tab.</div>
        </>
      ) : (
        <ol className="plan-steps">
          {plan.steps.map((s, i) => (
            <li key={i} className={`plan-step ${s.status}`} data-step-status={s.status}>
              <button className="plan-step-head" onClick={() => setOpen(open === i ? null : i)} disabled={!s.output}>
                {s.status === "done" && <CircleCheck size={ICON} className="ok" />}
                {s.status === "running" && <span className="spin" />}
                {s.status === "failed" && <CircleX size={ICON} className="bad" />}
                {s.status === "todo" && <span className="plan-n small">{i + 1}</span>}
                <span className="grow">
                  <span className="t">{s.title}</span>
                  {s.detail && <span className="d">{s.detail}</span>}
                </span>
                {s.output && <ChevronRight size={ICON_SMALL} className={open === i ? "rot" : ""} />}
              </button>
              {open === i && s.output && (
                <div className="plan-output">
                  <Markdown text={s.output} />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {plan.error && <div className="alert error">{plan.error}</div>}
      {error && <div className="alert error">{error}</div>}
      {canEdit && !draft && (
        <div className="row">
          {(plan.status === "queued" || plan.status === "running") && (
            <button className="btn secondary sm" onClick={() => act("stop", "/stop")} disabled={!!busy}>
              <Pause size={ICON_SMALL} /> Stop
            </button>
          )}
          {(plan.status === "stopped" || plan.status === "failed") && (
            <button className="btn sm" onClick={() => act("resume", "/resume")} disabled={!!busy}>
              <Play size={ICON_SMALL} /> Resume from step {Math.min(plan.current + 1, plan.steps.length)}
            </button>
          )}
          {plan.table_id && vaultId && (
            <Link className="btn ghost sm" href={`/vault/${vaultId}/review/${plan.table_id}`}>
              Open the review table
            </Link>
          )}
          {plan.memo_id && vaultId && (
            <Link className="btn ghost sm" href={`/vault/${vaultId}/documents/${plan.memo_id}`}>
              <FileText size={ICON_SMALL} /> Open the memo
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

const fmt = (n: number) => n.toLocaleString("en-US");

/** The side panel while a plan runs: files read, facts found, open questions and cost. */
export function TaskNotes({ plan, usage }: { plan: PlanData; usage: UsageNow | null }) {
  const tokens = Number(plan.tokens);
  return (
    <div className="rp-sec" data-testid="task-notes">
      <div className="rp-head">
        Task notes <span className="count">{STATUS_TEXT[plan.status]}</span>
      </div>
      <div className="note-label">Files read ({plan.notes.files.length})</div>
      {plan.notes.files.length ? (
        <ul className="note-list" data-testid="notes-files">
          {plan.notes.files.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      ) : (
        <div className="muted small">None yet.</div>
      )}
      <div className="note-label">Facts found ({plan.notes.facts.length})</div>
      {plan.notes.facts.length ? (
        <ul className="note-list" data-testid="notes-facts">
          {plan.notes.facts.map((f, i) => (
            <li key={i}>
              <span className="muted">Step {f.step}:</span> {f.text}
            </li>
          ))}
        </ul>
      ) : (
        <div className="muted small">None yet.</div>
      )}
      <div className="note-label">Open questions ({plan.notes.questions.length})</div>
      {plan.notes.questions.length ? (
        <ul className="note-list" data-testid="notes-questions">
          {plan.notes.questions.map((q, i) => (
            <li key={i}>{q}</li>
          ))}
        </ul>
      ) : (
        <div className="muted small">None yet.</div>
      )}
      <div className="note-label">Cost</div>
      <div className="small" data-testid="notes-cost">
        This task: {fmt(tokens)} tokens
        {usage && (
          <div className="muted">
            Firm this month: {fmt(usage.tokens)}
            {usage.limit > 0 ? ` of ${fmt(usage.limit)}` : ""} tokens
          </div>
        )}
      </div>
    </div>
  );
}
