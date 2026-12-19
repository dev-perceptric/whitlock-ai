"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, Check, Download, PenLine, TriangleAlert, X } from "lucide-react";
import { diffWords } from "diff";
import { api, downloadPost } from "@/lib/client";

type PlannedEdit = { find: string; replace: string; reason: string; found: boolean };

const PRESETS = [
  "Make this more favorable to our client, the buyer.",
  "Rewrite in plain English without changing the meaning.",
  "Fix inconsistent defined terms and cross-references.",
  "Make the confidentiality obligations mutual.",
];

/** Ask for edits, review them one by one, then get a Word file with tracked changes. */
export function Redline({ documentId, vaultId, filename, canEdit }: { documentId: string; vaultId: string; filename: string; canEdit: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [edits, setEdits] = useState<PlannedEdit[] | null>(null);
  const [accepted, setAccepted] = useState<boolean[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ documentId: string; filename: string } | null>(null);

  async function plan() {
    setBusy("plan");
    setError("");
    setSaved(null);
    try {
      const r = await api<{ edits: PlannedEdit[] }>(`/api/documents/${documentId}/redline-plan`, { body: { instructions } });
      setEdits(r.edits);
      setAccepted(r.edits.map((e) => e.found));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  const chosen = (edits ?? []).filter((e, i) => accepted[i] && e.found).map(({ find, replace, reason }) => ({ find, replace, reason }));

  async function download() {
    setBusy("download");
    setError("");
    try {
      await downloadPost(`/api/documents/${documentId}/redline`, { edits: chosen }, `${filename} (Whitlock redline).docx`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function save() {
    setBusy("save");
    setError("");
    try {
      setSaved(await api<{ documentId: string; filename: string }>(`/api/documents/${documentId}/redline`, { body: { edits: chosen, save: true } }));
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  function close() {
    setOpen(false);
    setEdits(null);
    setError("");
    setSaved(null);
  }

  if (!open) {
    return (
      <button className="btn secondary" onClick={() => setOpen(true)}>
        <PenLine size={15} /> Redline
      </button>
    );
  }

  const planning = busy === "plan" ? "Reading the document..." : "Propose edits";
  const saving = busy === "save" ? "Saving..." : "Save to Vault";

  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal wide" role="dialog" aria-label="Redline" onMouseDown={(e) => e.stopPropagation()}>
        <div className="row">
          <h3>Redline</h3>
          <span className="spacer" />
          <button className="icon-btn" onClick={close} aria-label="Close">
            <X size={17} />
          </button>
        </div>
        <p className="muted small">Whitlock proposes edits. You pick which to keep. You get a Word file with tracked changes and a comment on each edit.</p>
        {error && <div className="alert error">{error}</div>}

        {!edits && (
          <>
            <div className="field">
              <label htmlFor="redline-instructions">What should change?</label>
              <textarea id="redline-instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={4} maxLength={4000} placeholder="For example: cap liability at fees paid in the last 12 months." autoFocus />
            </div>
            <div className="preset-row">
              {PRESETS.map((p) => (
                <button key={p} className="chip" onClick={() => setInstructions(p)}>
                  {p}
                </button>
              ))}
            </div>
            <div className="modal-actions">
              <button className="btn secondary" onClick={close}>
                Cancel
              </button>
              <button className="btn" onClick={plan} disabled={!instructions.trim() || !!busy}>
                {planning}
              </button>
            </div>
          </>
        )}

        {edits && (
          <>
            {!edits.length && <div className="alert info">No edits were needed for those instructions.</div>}
            <div className="edit-list">
              {edits.map((e, i) => (
                <div key={i} className={`edit-item ${accepted[i] ? "on" : ""} ${e.found ? "" : "missing"}`}>
                  <div className="edit-head">
                    <span className="muted small">Edit {i + 1}</span>
                    <span className="spacer" />
                    {e.found ? (
                      <div className="seg">
                        <button className={accepted[i] ? "on" : ""} onClick={() => setAccepted((a) => a.map((x, j) => (j === i ? true : x)))}>
                          <Check size={13} /> Accept
                        </button>
                        <button className={accepted[i] ? "" : "on"} onClick={() => setAccepted((a) => a.map((x, j) => (j === i ? false : x)))}>
                          <X size={13} /> Reject
                        </button>
                      </div>
                    ) : (
                      <span className="pill amber">
                        <TriangleAlert size={12} /> Text not found, skipped
                      </span>
                    )}
                  </div>
                  <div className="edit-diff">
                    {diffWords(e.find, e.replace).map((part, j) => {
                      if (part.removed) return <del key={j}>{part.value}</del>;
                      if (part.added) return <ins key={j}>{part.value}</ins>;
                      return <span key={j}>{part.value}</span>;
                    })}
                  </div>
                  {e.reason && <div className="edit-reason">{e.reason}</div>}
                </div>
              ))}
            </div>
            {saved && (
              <div className="alert success">
                Saved as <Link href={`/vault/${vaultId}/documents/${saved.documentId}`}>{saved.filename}</Link>.
              </div>
            )}
            <div className="modal-actions">
              <button className="btn secondary" onClick={() => setEdits(null)} disabled={!!busy}>
                Back
              </button>
              <span className="spacer" />
              <span className="muted small">
                {chosen.length} of {edits.length} accepted
              </span>
              {canEdit && (
                <button className="btn secondary" onClick={save} disabled={!chosen.length || !!busy || !!saved}>
                  <Archive size={14} /> {saved ? "Saved" : saving}
                </button>
              )}
              <button className="btn" onClick={download} disabled={!chosen.length || !!busy}>
                <Download size={14} /> Download Word
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
