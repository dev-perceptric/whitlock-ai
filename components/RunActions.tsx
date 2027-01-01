"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileDown, Landmark, RotateCcw } from "lucide-react";
import { api, downloadPost } from "@/lib/client";
import type { Court } from "@/lib/court-paper";
import { CourtWizard } from "./CourtWizard";

export type RunState = "running" | "done" | "failed" | "stalled";

const PILL: Record<RunState, { cls: string; text: string }> = {
  running: { cls: "amber", text: "Running" },
  done: { cls: "green", text: "Done" },
  failed: { cls: "red", text: "Failed" },
  stalled: { cls: "red", text: "Stopped" },
};

export function RunStatus({ status }: { status: string }) {
  const p = PILL[status as RunState] ?? PILL.running;
  return <span className={`pill ${p.cls}`}>{p.text}</span>;
}

/** The longest title a Word file takes. */
const TITLE_MAX = 200;

/** Retry for failed or stopped runs, and Word download for finished output. */
export function RunActions({
  runId,
  state,
  title: fullTitle,
  outputs,
  deleted,
}: {
  runId: string;
  state: RunState;
  title: string;
  outputs: { title: string; output: string }[];
  /** The workflow was deleted, so there is nothing to run again. */
  deleted: boolean;
}) {
  // A run on several files has all their names in its title.
  const title = fullTitle.length > TITLE_MAX ? `${fullTitle.slice(0, TITLE_MAX - 1)}…` : fullTitle;
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const [building, setBuilding] = useState(false);
  const [court, setCourt] = useState<Court | null>(null);
  const canRetry = !deleted && (state === "failed" || state === "stalled");

  async function retry() {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ runId: string }>(`/api/workflow-runs/${runId}/retry`, { body: {} });
      router.push(`/workflows/runs/${r.runId}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function word() {
    setError("");
    try {
      const markdown = outputs.map((o) => `## ${o.title}\n\n${o.output}`).join("\n\n");
      await downloadPost("/api/docx", { title, markdown }, `${title}.docx`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  /** One part of the run, laid out for a court. */
  async function file(layout: Court, part: number) {
    setError("");
    setBuilding(true);
    setCourt(layout);
    try {
      await downloadPost("/api/docx", { title: layout.title, markdown: outputs[part].output, court: layout }, `${layout.title}.docx`);
      setAsking(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBuilding(false);
    }
  }

  return (
    <>
      {error && !asking && <span className="error-text">{error}</span>}
      {outputs.length > 0 && (
        <>
          <button type="button" className="btn secondary" onClick={() => setAsking(true)} data-testid="court-format">
            <Landmark size={15} /> Court format
          </button>
          <button type="button" className="btn secondary" onClick={word}>
            <FileDown size={15} /> Download Word
          </button>
        </>
      )}
      {asking && <CourtWizard title={title} start={court} parts={outputs} busy={building} error={error} onFinish={(c, part) => void file(c, part)} onClose={() => { setAsking(false); setError(""); }} />}
      {canRetry && (
        <button type="button" className="btn" onClick={retry} disabled={busy}>
          <RotateCcw size={15} /> {busy ? "Starting..." : "Retry"}
        </button>
      )}
    </>
  );
}
