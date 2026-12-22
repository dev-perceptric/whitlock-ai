"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, Check, Download, X } from "lucide-react";
import { diffWords } from "diff";
import { api, downloadPost } from "@/lib/client";

export type OutEdit = { find: string; replace: string; reason: string };

/** One change, with the old words struck out and the new ones underlined. */
export function EditDiff({ find, replace }: { find: string; replace: string }) {
  return (
    <div className="edit-diff">
      {diffWords(find, replace).map((part, j) => {
        if (part.removed) return <del key={j}>{part.value}</del>;
        if (part.added) return <ins key={j}>{part.value}</ins>;
        return <span key={j}>{part.value}</span>;
      })}
    </div>
  );
}

/** Two buttons to take or leave one suggested change. */
export function TakeOrLeave({ on, set, words = ["Accept", "Reject"] }: { on: boolean; set: (on: boolean) => void; words?: [string, string] }) {
  return (
    <div className="seg">
      <button type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => set(true)}>
        <Check size={13} /> {words[0]}
      </button>
      <button type="button" className={on ? "" : "on"} aria-pressed={!on} onClick={() => set(false)}>
        <X size={13} /> {words[1]}
      </button>
    </div>
  );
}

/** Turn the picked edits into a Word file with tracked changes: download it, or save it next to the original. */
export function RedlineOut({
  documentId,
  vaultId,
  filename,
  canEdit,
  chosen,
  count,
  saveLabel = "Save to Vault",
  onOut,
  onBack,
}: {
  documentId: string;
  vaultId: string;
  filename: string;
  canEdit: boolean;
  chosen: OutEdit[];
  count: string;
  saveLabel?: string;
  /** Runs after a file was made, for example to count which edits were used. */
  onOut?: () => Promise<void>;
  onBack?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ documentId: string; filename: string; key: string } | null>(null);
  const key = JSON.stringify(chosen);
  const done = saved?.key === key;

  async function go(what: "save" | "download") {
    setBusy(what);
    setError("");
    try {
      if (what === "download") await downloadPost(`/api/documents/${documentId}/redline`, { edits: chosen }, `${filename} (Whitlock redline).docx`);
      else setSaved({ ...(await api<{ documentId: string; filename: string }>(`/api/documents/${documentId}/redline`, { body: { edits: chosen, save: true } })), key });
      await onOut?.();
      if (what === "save") router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      {error && <div className="alert error space-top">{error}</div>}
      {saved && (
        <div className="alert success space-top">
          Saved as <Link href={`/vault/${vaultId}/documents/${saved.documentId}`}>{saved.filename}</Link>.
        </div>
      )}
      <div className="form-actions">
        {onBack && (
          <button type="button" className="btn secondary" onClick={onBack} disabled={!!busy}>
            Back
          </button>
        )}
        <span className="spacer" />
        <span className="muted small">{count}</span>
        {canEdit && (
          <button type="button" className="btn secondary" onClick={() => go("save")} disabled={!chosen.length || !!busy || done} data-testid="redline-save">
            <Archive size={14} /> {done ? "Saved" : busy === "save" ? "Saving..." : saveLabel}
          </button>
        )}
        <button type="button" className="btn" onClick={() => go("download")} disabled={!chosen.length || !!busy} data-testid="redline-download">
          <Download size={14} /> Download Word
        </button>
      </div>
    </>
  );
}
