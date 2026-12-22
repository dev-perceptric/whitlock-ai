"use client";

import { useState } from "react";
import { PenLine, TriangleAlert } from "lucide-react";
import { api } from "@/lib/client";
import { EditDiff, RedlineOut, TakeOrLeave } from "./RedlineOut";
import { Panel } from "./Wizard";

type PlannedEdit = { find: string; replace: string; reason: string; found: boolean };

const PRESETS = [
  "Make this more favorable to our client, the buyer.",
  "Rewrite in plain English without changing the meaning.",
  "Fix inconsistent defined terms and cross-references.",
  "Make the confidentiality obligations mutual.",
];

/** Ask for edits, review them one by one, then get a Word file with tracked changes. */
export function Redline({ documentId, vaultId, filename, canEdit }: { documentId: string; vaultId: string; filename: string; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [edits, setEdits] = useState<PlannedEdit[] | null>(null);
  const [accepted, setAccepted] = useState<boolean[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function plan() {
    setBusy("plan");
    setError("");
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

  function close() {
    setOpen(false);
    setEdits(null);
    setError("");
  }

  if (!open) {
    return (
      <button className="btn secondary" onClick={() => setOpen(true)}>
        <PenLine size={15} /> Redline
      </button>
    );
  }

  const planning = busy === "plan" ? "Reading the document..." : "Propose edits";

  return (
    <Panel title="Redline" onClose={close} wide>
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
          <div className="form-actions">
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
                    <TakeOrLeave on={accepted[i]} set={(v) => setAccepted((a) => a.map((x, j) => (j === i ? v : x)))} />
                  ) : (
                    <span className="pill amber">
                      <TriangleAlert size={12} /> Text not found, skipped
                    </span>
                  )}
                </div>
                <EditDiff find={e.find} replace={e.replace} />
                {e.reason && <div className="edit-reason">{e.reason}</div>}
              </div>
            ))}
          </div>
          <RedlineOut documentId={documentId} vaultId={vaultId} filename={filename} canEdit={canEdit} chosen={chosen} count={`${chosen.length} of ${edits.length} accepted`} onBack={() => setEdits(null)} />
        </>
      )}
    </Panel>
  );
}
