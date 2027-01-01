"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Archive, Check, Download, TriangleAlert, X } from "lucide-react";
import { diffWords } from "diff";
import { api, downloadPost } from "@/lib/client";
import { SKIPPED_HEADER, type Skipped } from "@/lib/redline-input";
import { WHY_TEXT, type Why } from "@/lib/textmatch";

/** `paragraph` says which paragraph the edit was written for. */
export type OutEdit = { find: string; replace: string; reason: string; paragraph?: number };
export type PlacedEdit = OutEdit & { found: boolean; why?: Why | null };
type LeftOut = { find: string; why: Why };

const SKIPPED_CHARS = 120;

export const outEdit = ({ find, replace, reason, paragraph }: OutEdit): OutEdit => ({ find, replace, reason, paragraph });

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

/** Says why a suggested change can't be made, so the person can make it by hand. */
export function NotPlaced({ why }: { why?: Why | null }) {
  return (
    <span className="pill amber" data-testid="edit-not-placed">
      <TriangleAlert size={12} /> {WHY_TEXT[why ?? "missing"]}
    </span>
  );
}

/** The edits that are not in the Word file that was just made. */
export function SkippedEdits({ items }: { items: LeftOut[] }) {
  if (!items.length) return null;
  return (
    <div className="alert warn space-top" data-testid="redline-skipped">
      {items.length === 1 ? "One edit isn't" : `${items.length} edits aren't`} in the Word file. Please make {items.length === 1 ? "it" : "them"} by hand.
      <ul>
        {items.map((x, i) => (
          <li key={i}>
            “{x.find.length > SKIPPED_CHARS ? `${x.find.slice(0, SKIPPED_CHARS)}...` : x.find}”: {WHY_TEXT[x.why]}.
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Makes the Word file: downloads it, or saves it next to the original. `onOut` runs once, after the first file. */
export function useRedlineFile({ documentId, filename, chosen, onOut }: { documentId: string; filename: string; chosen: OutEdit[]; onOut?: () => Promise<void> }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ documentId: string; filename: string; key: string } | null>(null);
  const [leftOut, setLeftOut] = useState<LeftOut[]>([]);
  const counted = useRef(false);
  const key = JSON.stringify(chosen);

  async function go(what: "save" | "download") {
    setBusy(what);
    setError("");
    setLeftOut([]);
    const url = `/api/documents/${documentId}/redline`;
    try {
      let skipped: Skipped[];
      if (what === "download") {
        const headers = await downloadPost(url, { edits: chosen }, `${filename} (Whitlock redline).docx`);
        skipped = JSON.parse(headers.get(SKIPPED_HEADER) ?? "[]") as Skipped[];
      } else {
        const r = await api<{ documentId: string; filename: string; skipped: Skipped[] }>(url, { body: { edits: chosen, save: true } });
        setSaved({ documentId: r.documentId, filename: r.filename, key });
        skipped = r.skipped;
      }
      setLeftOut(skipped.map((s) => ({ find: chosen[s.index]?.find ?? "", why: s.why })));
      if (!counted.current) {
        counted.current = true;
        await onOut?.();
      }
      if (what === "save") router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  return { busy, error, saved, done: saved?.key === key, leftOut, go };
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
  /** Runs once, after the first file was made, for example to count which edits were used. */
  onOut?: () => Promise<void>;
  onBack?: () => void;
}) {
  const { busy, error, saved, done, leftOut, go } = useRedlineFile({ documentId, filename, chosen, onOut });

  return (
    <>
      {error && <div className="alert error space-top">{error}</div>}
      <SkippedEdits items={leftOut} />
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
