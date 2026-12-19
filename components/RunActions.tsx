"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileDown, RotateCcw } from "lucide-react";
import { api, downloadPost } from "@/lib/client";

export type RunState = "running" | "done" | "failed" | "stalled";

const PILL: Record<RunState, { cls: string; text: string }> = {
  running: { cls: "amber", text: "running" },
  done: { cls: "green", text: "done" },
  failed: { cls: "red", text: "failed" },
  stalled: { cls: "red", text: "stopped" },
};

export function RunStatus({ status }: { status: string }) {
  const p = PILL[status as RunState] ?? PILL.running;
  return <span className={`pill ${p.cls}`}>{p.text}</span>;
}

/** Retry for failed or stopped runs, and Word download for finished output. */
export function RunActions({
  runId,
  state,
  title,
  outputs,
}: {
  runId: string;
  state: RunState;
  title: string;
  outputs: { title: string; output: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canRetry = state === "failed" || state === "stalled";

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

  return (
    <>
      {error && <span className="error-text">{error}</span>}
      {outputs.length > 0 && (
        <button type="button" className="btn secondary" onClick={word}>
          <FileDown size={15} /> Download Word
        </button>
      )}
      {canRetry && (
        <button type="button" className="btn" onClick={retry} disabled={busy}>
          <RotateCcw size={15} /> {busy ? "Starting..." : "Retry"}
        </button>
      )}
    </>
  );
}
