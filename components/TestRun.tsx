"use client";

import { useEffect, useRef, useState } from "react";
import { FlaskConical, Play } from "lucide-react";
import { api } from "@/lib/client";
import { inputName, type InputType, type PracticeArea } from "@/lib/templates";
import { Markdown } from "./Markdown";
import { Select } from "./Select";

export type Sample = { id: string; filename: string; vault_id: string; vault_name: string };

type Draft = {
  name: string;
  description: string;
  practiceArea: PracticeArea;
  steps: { title: string; prompt: string }[];
  inputs: { key?: string; label: string; type: InputType }[];
};

type Run = { status: "running" | "done" | "failed"; outputs: { title: string; output: string }[]; error: string | null };
type Value = { documentId?: string; documentIds?: string[]; vaultId?: string; text?: string };

const POLL_MS = 2000;
/** Checks that may fail in a row, about a minute, before the page stops waiting. */
const MAX_MISSES = 30;
/** A "several files" input needs at least this many. */
const MIN_FILES = 2;

/** How each input type is filled from the one sample file (and sample text). */
const FILL: Record<InputType, (sample: Sample, all: Sample[], text: string) => Value> = {
  file: (s) => ({ documentId: s.id }),
  files: (s, all) => ({ documentIds: [s.id, ...all.filter((x) => x.id !== s.id && x.vault_id === s.vault_id).map((x) => x.id)].slice(0, MIN_FILES) }),
  vault: (s) => ({ vaultId: s.vault_id }),
  text: (_s, _all, text) => ({ text: text || "Sample" }),
};

/** Run the workflow being edited on one sample file and show each step's output. */
export function TestRun({
  samples,
  workflow,
  blocked,
  draftId,
  onDraft,
}: {
  samples: Sample[];
  workflow: Draft;
  blocked: boolean;
  draftId: string;
  onDraft: (id: string) => void;
}) {
  const [sampleId, setSampleId] = useState(samples[0]?.id ?? "");
  const [text, setText] = useState("");
  const [runId, setRunId] = useState("");
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const hasText = workflow.inputs.some((x) => x.type === "text");

  const misses = useRef(0);

  useEffect(() => {
    if (!runId || run?.status === "done" || run?.status === "failed") return;
    const timer = setTimeout(async () => {
      try {
        setRun(await api<Run>(`/api/workflow-runs/${runId}`));
        misses.current = 0;
        setError("");
      } catch (err) {
        // The run goes on without this page, so a lost connection only means checking again.
        misses.current++;
        setError((err as Error).message);
        setRun((r) => r && (misses.current < MAX_MISSES ? { ...r } : { ...r, status: "failed", error: "Whitlock lost touch with this test. Please try it again." }));
      }
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [runId, run]);

  const canStart = !busy && !blocked && run?.status !== "running";

  const start = async () => {
    const sample = samples.find((x) => x.id === sampleId);
    if (!sample) return;
    const specs = workflow.inputs.length ? workflow.inputs : [{ label: "input", type: "file" as InputType }];
    const inputs = Object.fromEntries(specs.map((x) => [inputName(x), FILL[x.type](sample, samples, text)]));
    setBusy(true);
    setError("");
    setRun(null);
    misses.current = 0;
    try {
      const r = await api<{ draftId: string; runId: string }>("/api/workflows/test-run", { body: { ...workflow, draftId, values: inputs } });
      onDraft(r.draftId);
      setRunId(r.runId);
      setRun({ status: "running", outputs: [], error: null });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" data-testid="test-run">
      <h2>
        <FlaskConical size={16} /> Test run
      </h2>
      {samples.length === 0 ? (
        <div className="muted small">Upload a file to a Vault, then try this workflow on it before you save.</div>
      ) : (
        <div className="row test-run-row">
          <Select value={sampleId} onChange={setSampleId} aria-label="Sample file" options={samples.map((x) => ({ value: x.id, label: `${x.filename} · ${x.vault_name}` }))} />
          {hasText && <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Sample answer for text inputs" aria-label="Sample text" onKeyDown={(e) => { if (e.key !== "Enter") return; e.preventDefault(); if (canStart) void start(); }} maxLength={5000} />}
          <button type="button" className="btn secondary sm" onClick={start} disabled={!canStart}>
            <Play size={13} /> {run?.status === "running" ? "Running..." : "Try it"}
          </button>
        </div>
      )}
      {error && <div className="alert error">{error}</div>}
      {run && (
        <div className="test-output" data-testid="test-output">
          {run.outputs.map((o, i) => (
            <details key={i} open={i === run.outputs.length - 1}>
              <summary>
                <b>
                  {i + 1}. {o.title}
                </b>
              </summary>
              <Markdown text={o.output} />
            </details>
          ))}
          {run.status === "running" && (
            <div className="muted small">
              Running step {run.outputs.length + 1} of {workflow.steps.length}...
            </div>
          )}
          {run.status === "done" && <div className="alert small">Test finished. Save the workflow to add it to the firm&apos;s list.</div>}
          {run.status === "failed" && <div className="alert error">{run.error ?? "The test run failed."}</div>}
        </div>
      )}
    </div>
  );
}
