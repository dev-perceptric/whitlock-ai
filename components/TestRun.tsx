"use client";

import { useEffect, useState } from "react";
import { FlaskConical } from "lucide-react";
import { api } from "@/lib/client";
import type { InputType, PracticeArea } from "@/lib/templates";
import { Markdown } from "./Markdown";

export type Sample = { id: string; filename: string; vault_id: string; vault_name: string };

type Draft = {
  name: string;
  description: string;
  practiceArea: PracticeArea;
  steps: { title: string; prompt: string }[];
  inputs: { label: string; type: InputType }[];
};

type Run = { status: "running" | "done" | "failed"; outputs: { title: string; output: string }[]; error: string | null };
type Value = { documentId?: string; documentIds?: string[]; vaultId?: string; text?: string };

const POLL_MS = 2000;
/** A "several files" input needs at least this many. */
const MIN_FILES = 2;

/** The prompt name for an input label, as the server makes it. */
function keyFor(label: string): string {
  // Accepts: runs of anything but a-z and 0-9, so "Client notes!" becomes "client_notes_".
  // Rejects: nothing; plain letters and digits are left as they are ("notes2" stays "notes2").
  // https://regex101.com/?regex=%5B%5Ea-z0-9%5D%2B&flags=g&testString=client%20notes!
  const key = label.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  // Accepts: underscores at the start or end, as in "_client_notes_".
  // Rejects: underscores in the middle, as in "client_notes".
  // https://regex101.com/?regex=%5E_%2B%7C_%2B%24&flags=g&testString=_client_notes_
  return key.replace(/^_+|_+$/g, "") || "input";
}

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

  useEffect(() => {
    if (!runId || run?.status === "done" || run?.status === "failed") return;
    const timer = setTimeout(async () => {
      try {
        setRun(await api<Run>(`/api/workflow-runs/${runId}`));
      } catch (err) {
        setError((err as Error).message);
      }
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [runId, run]);

  const start = async () => {
    const sample = samples.find((x) => x.id === sampleId);
    if (!sample) return;
    const specs = workflow.inputs.length ? workflow.inputs : [{ label: "input", type: "file" as InputType }];
    const inputs = Object.fromEntries(specs.map((x) => [keyFor(x.label), FILL[x.type](sample, samples, text)]));
    setBusy(true);
    setError("");
    setRun(null);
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
      <p className="small muted">Run this workflow on one sample file before you save it. The test does not show in the firm&apos;s list.</p>
      {samples.length === 0 ? (
        <div className="muted small">Upload a file to a Vault to test with it.</div>
      ) : (
        <div className="row test-run-row">
          <select value={sampleId} onChange={(e) => setSampleId(e.target.value)} aria-label="Sample file">
            {samples.map((x) => (
              <option key={x.id} value={x.id}>
                {x.filename} · {x.vault_name}
              </option>
            ))}
          </select>
          {hasText && <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Sample answer for text inputs" aria-label="Sample text" maxLength={5000} />}
          <button type="button" className="btn secondary sm" onClick={start} disabled={busy || blocked || run?.status === "running"}>
            {run?.status === "running" ? "Running..." : "Run test"}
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
