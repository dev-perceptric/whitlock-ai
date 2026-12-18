"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

type Doc = { id: string; filename: string; vault_name: string };

export function RunWorkflow({ workflowId, docs }: { workflowId: string; docs: Doc[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<"doc" | "text">(docs.length ? "doc" : "text");
  const [documentId, setDocumentId] = useState(docs[0]?.id ?? "");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ runId: string }>(`/api/workflows/${workflowId}/run`, {
        body: mode === "doc" ? { documentId } : { text },
      });
      router.push(`/workflows/runs/${r.runId}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={run}>
      {error && <div className="alert error">{error}</div>}
      <div className="row" style={{ marginBottom: 12 }}>
        <label className="row" style={{ margin: 0, fontWeight: 400 }}>
          <input type="radio" checked={mode === "doc"} onChange={() => setMode("doc")} disabled={!docs.length} /> A file from a Vault
        </label>
        <label className="row" style={{ margin: 0, fontWeight: 400 }}>
          <input type="radio" checked={mode === "text"} onChange={() => setMode("text")} /> Paste text
        </label>
      </div>
      {mode === "doc" ? (
        <select value={documentId} onChange={(e) => setDocumentId(e.target.value)} aria-label="Document" required>
          {docs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.vault_name} / {d.filename}
            </option>
          ))}
        </select>
      ) : (
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the document text here..." required style={{ minHeight: 160 }} aria-label="Input text" />
      )}
      <div className="row" style={{ marginTop: 12 }}>
        {busy && <span className="muted small">Running each step. Long documents can take a few minutes; keep this page open.</span>}
        <span className="spacer" />
        <button className="btn" type="submit" disabled={busy || (mode === "doc" ? !documentId : !text.trim())}>
          {busy ? "Running..." : "Run workflow"}
        </button>
      </div>
    </form>
  );
}
