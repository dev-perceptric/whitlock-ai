"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileText, Play, Type } from "lucide-react";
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
      <div className="seg" style={{ marginBottom: 12 }}>
        <button type="button" className={mode === "doc" ? "on" : ""} onClick={() => setMode("doc")} disabled={!docs.length}>
          <FileText size={13} /> Vault file
        </button>
        <button type="button" className={mode === "text" ? "on" : ""} onClick={() => setMode("text")}>
          <Type size={13} /> Paste text
        </button>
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
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the document text here..." required style={{ minHeight: 140 }} aria-label="Input text" />
      )}
      <button className="btn" type="submit" style={{ width: "100%", marginTop: 12 }} disabled={busy || (mode === "doc" ? !documentId : !text.trim())}>
        <Play size={14} /> {busy ? "Running each step..." : "Run workflow"}
      </button>
      {busy && <div className="hint">Long documents can take a few minutes. Keep this page open.</div>}
    </form>
  );
}
