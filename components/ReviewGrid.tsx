"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

type Column = { id: string; label: string; question: string };
type Doc = { id: string; filename: string; status: string };
type Cell = { column_id: string; document_id: string; status: string; answer: string; quote: string; page_no: number | null; found: boolean; note: string };

const PRESETS: { label: string; question: string }[] = [
  { label: "Parties", question: "Who are the parties to this document?" },
  { label: "Effective date", question: "What is the effective date?" },
  { label: "Governing law", question: "What law governs this agreement?" },
  { label: "Term", question: "How long does the agreement last, and does it renew?" },
  { label: "Termination", question: "How can a party terminate, and how much notice is required?" },
  { label: "Liability cap", question: "Is liability capped? If so, at what amount?" },
  { label: "Assignment", question: "Can the agreement be assigned without consent?" },
];

export function ReviewGrid({ tableId, vaultId, columns, docs, cells }: { tableId: string; vaultId: string; columns: Column[]; docs: Doc[]; cells: Cell[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [label, setLabel] = useState("");
  const [question, setQuestion] = useState("");

  const cell = new Map(cells.map((c) => [`${c.column_id}:${c.document_id}`, c]));
  const readyDocs = docs.filter((d) => d.status === "ready");
  const empty = readyDocs.length * columns.length - readyDocs.reduce((n, d) => n + columns.filter((c) => cell.has(`${c.id}:${d.id}`)).length, 0);

  async function addColumn(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api(`/api/review-tables/${tableId}/columns`, { body: { label, question } });
      setLabel("");
      setQuestion("");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function run() {
    setBusy(true);
    setError("");
    try {
      // The server fills cells in batches; keep calling until none are left.
      for (let i = 0; i < 100; i++) {
        const r = await api<{ processed: number; remaining: number; error: string | null }>(`/api/review-tables/${tableId}/run`, { body: {} });
        router.refresh();
        if (r.error) throw new Error(r.error);
        setProgress(r.remaining ? `${r.remaining} cells left...` : "");
        if (!r.remaining || !r.processed) break;
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      setProgress("");
      router.refresh();
    }
  }

  async function removeColumn(id: string) {
    if (!window.confirm("Delete this column and its answers?")) return;
    try {
      await api(`/api/review-columns/${id}`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="stack">
      {error && <div className="alert error">{error}</div>}
      <div className="card">
        <form onSubmit={addColumn}>
          <div className="row" style={{ alignItems: "flex-end" }}>
            <div style={{ width: 200 }}>
              <label htmlFor="col-label">Column</label>
              <input id="col-label" type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Governing law" required maxLength={60} />
            </div>
            <div style={{ flex: 1, minWidth: 240 }}>
              <label htmlFor="col-q">Question to ask each file</label>
              <input id="col-q" type="text" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="What law governs this agreement?" required maxLength={1000} />
            </div>
            <button className="btn secondary" type="submit">
              Add column
            </button>
          </div>
        </form>
        <div className="row" style={{ marginTop: 10 }}>
          <span className="muted small">Quick add:</span>
          {PRESETS.filter((p) => !columns.some((c) => c.label === p.label)).map((p) => (
            <button
              key={p.label}
              className="btn ghost sm"
              onClick={() => {
                setLabel(p.label);
                setQuestion(p.question);
              }}
            >
              + {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="row">
        <button className="btn" onClick={run} disabled={busy || empty === 0 || columns.length === 0}>
          {busy ? "Running..." : empty > 0 ? `Fill ${empty} empty ${empty === 1 ? "cell" : "cells"}` : "All cells filled"}
        </button>
        {progress && <span className="muted small">{progress}</span>}
        <span className="spacer" />
        <a className="btn secondary" href={`/api/review-tables/${tableId}/export`}>
          Export CSV
        </a>
      </div>

      {docs.length === 0 ? (
        <div className="empty">
          This Vault has no files yet. <Link href={`/vault/${vaultId}`}>Upload files</Link> first.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="review">
            <thead>
              <tr>
                <th>Document</th>
                {columns.map((c) => (
                  <th key={c.id}>
                    <div className="row" style={{ flexWrap: "nowrap" }}>
                      <span style={{ flex: 1 }}>{c.label}</span>
                      <button className="btn ghost sm" title="Delete column" aria-label={`Delete column ${c.label}`} onClick={() => removeColumn(c.id)}>
                        ×
                      </button>
                    </div>
                    <div className="col-q">{c.question}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id}>
                  <td>
                    <Link href={`/vault/${vaultId}/documents/${d.id}`}>{d.filename}</Link>
                    {d.status !== "ready" && <div className="muted small">{d.status}</div>}
                  </td>
                  {columns.map((c) => {
                    const v = cell.get(`${c.id}:${d.id}`);
                    return (
                      <td key={c.id}>
                        {!v ? (
                          <span className="cell-none">{busy ? "..." : "—"}</span>
                        ) : v.status === "error" ? (
                          <span className="badge red">Error</span>
                        ) : !v.found ? (
                          <span className="cell-none">Not found</span>
                        ) : (
                          <>
                            <div className="cell-answer">{v.answer}</div>
                            {v.quote && (
                              <div className="cell-quote">
                                “{v.quote.length > 220 ? v.quote.slice(0, 220) + "..." : v.quote}”
                                {v.page_no && (
                                  <>
                                    {" "}
                                    <Link href={`/vault/${vaultId}/documents/${d.id}?page=${v.page_no}&q=${encodeURIComponent(v.quote.slice(0, 500))}#page-${v.page_no}`}>
                                      p. {v.page_no}
                                    </Link>
                                  </>
                                )}
                              </div>
                            )}
                          </>
                        )}
                        {v?.note && <div className="hint">{v.note}</div>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
