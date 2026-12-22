"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, Download, FileUp, X } from "lucide-react";
import { api, downloadPost, formatDate } from "@/lib/client";
import type { TrackedChange } from "@/lib/tracked-changes";

const SHOWN_FIRST = 8;
const KIND: Record<TrackedChange["kind"], string> = { text: "", row: "Table row", move: "Moved", format: "Formatting" };

/** The tracked changes already in a Word file. Accept or reject each, then keep the result. Shows nothing when there are none. */
export function TrackedChanges({ documentId, filename, canEdit }: { documentId: string; filename: string; canEdit: boolean }) {
  const router = useRouter();
  const [file, setFile] = useState<{ version: number; changes: TrackedChange[] } | null>(null);
  const [picks, setPicks] = useState<Record<string, boolean>>({});
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [again, setAgain] = useState(0);

  useEffect(() => {
    let live = true;
    api<{ version: number; changes: TrackedChange[] }>(`/api/documents/${documentId}/changes`)
      .then((r) => live && (setFile(r), setPicks({})))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [documentId, again]);

  if (!file?.changes.length) return null;
  const { changes, version } = file;
  const decisions = Object.entries(picks).map(([id, accept]) => ({ id, accept }));
  const people = [...new Set(changes.map((c) => c.author || "Someone"))];
  const pickAll = (accept: boolean) => setPicks(Object.fromEntries(changes.map((c) => [c.id, accept])));
  const pick = (id: string, accept: boolean) =>
    setPicks((p) => {
      const { [id]: was, ...rest } = p;
      return was === accept ? rest : { ...rest, [id]: accept };
    });

  async function finish(save: boolean) {
    setBusy(save ? "save" : "download");
    setError("");
    try {
      const body = { version, decisions, save };
      if (!save) return await downloadPost(`/api/documents/${documentId}/changes`, body, filename);
      await api(`/api/documents/${documentId}/changes`, { body });
      setAgain((n) => n + 1);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="card" id="changes" data-testid="tracked-changes">
      <div className="row">
        <h2>
          Tracked changes <span className="count muted small">{changes.length}</span>
        </h2>
        <span className="spacer" />
        <button type="button" className="btn ghost sm" onClick={() => pickAll(true)}>
          <Check size={14} /> Accept all
        </button>
        <button type="button" className="btn ghost sm" onClick={() => pickAll(false)}>
          <X size={14} /> Reject all
        </button>
      </div>
      <p className="muted small">
        From {people.slice(0, 3).join(", ")}
        {people.length > 3 ? ` and ${people.length - 3} more` : ""}. The ones you leave open stay tracked in the file.
      </p>
      <div className="edit-list">
        {(all ? changes : changes.slice(0, SHOWN_FIRST)).map((c) => (
          <div key={c.id} className={`edit-item ${picks[c.id] ? "on" : ""}`} data-testid="tracked-change">
            <div className="edit-head">
              <span className="muted small">
                {c.author || "Someone"}
                {c.date && ` · ${formatDate(c.date)}`}
              </span>
              {KIND[c.kind] && <span className="pill">{KIND[c.kind]}</span>}
              <span className="spacer" />
              <div className="seg">
                <button type="button" className={picks[c.id] === true ? "on" : ""} aria-pressed={picks[c.id] === true} onClick={() => pick(c.id, true)}>
                  <Check size={13} /> Accept
                </button>
                <button type="button" className={picks[c.id] === false ? "on" : ""} aria-pressed={picks[c.id] === false} onClick={() => pick(c.id, false)}>
                  <X size={13} /> Reject
                </button>
              </div>
            </div>
            <div className="edit-diff">
              {c.before}
              {c.removed && <del>{c.removed}</del>}
              {c.added && (c.kind === "format" ? <b>{c.added}</b> : <ins>{c.added}</ins>)}
              {c.after}
            </div>
          </div>
        ))}
      </div>
      {changes.length > SHOWN_FIRST && (
        <button type="button" className="link small space-top" onClick={() => setAll((x) => !x)} aria-expanded={all}>
          {all ? "Show fewer" : `Show ${changes.length - SHOWN_FIRST} more`}
        </button>
      )}
      {error && <div className="alert error space-top">{error}</div>}
      <div className="form-actions">
        <span className="spacer" />
        <span className="muted small">
          {decisions.length} of {changes.length} decided
        </span>
        <button type="button" className={canEdit ? "btn secondary" : "btn"} onClick={() => finish(false)} disabled={!decisions.length || !!busy}>
          <Download size={14} /> Download Word
        </button>
        {canEdit && (
          <button type="button" className="btn" onClick={() => finish(true)} disabled={!decisions.length || !!busy} data-testid="changes-save">
            <FileUp size={14} /> {busy === "save" ? "Saving..." : "Save as new version"}
          </button>
        )}
      </div>
    </div>
  );
}
