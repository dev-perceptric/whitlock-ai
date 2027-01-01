"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Archive, Check, Copy, Download, FileText, Landmark, RotateCcw, X } from "lucide-react";
import { api, downloadPost } from "@/lib/client";
import { PAPER_LABEL, type Court } from "@/lib/court-paper";
import { draftTitle } from "@/lib/draft-doc";
import { confirmBox } from "./Confirm";
import { CourtWizard } from "./CourtWizard";
import { Markdown } from "./Markdown";
import { useAutosave, type SaveState } from "./useAutosave";

const DraftEditor = dynamic(() => import("./DraftEditor").then((m) => m.DraftEditor), { ssr: false, loading: () => <div className="muted small">Opening the document...</div> });

type Props = {
  original: string;
  /** The person's own version, if they have changed it. */
  edited: string | null;
  /** Used as the file's name when the draft has no heading. */
  name: string;
  /** Saves the person's version, or goes back to the original (null). Leave it out for people who can only read. */
  save: ((text: string | null) => Promise<unknown>) | null;
  vaultId: string | null;
  /** The numbers of the sources the answer cites. Word files leave those marks out. */
  sources: number[];
  onClose: () => void;
};

const COPIED_MS = 1500;
const STATE_LABEL: Record<SaveState, string> = { idle: "", saving: "Saving...", saved: "Saved", failed: "Not saved yet." };

/** Side panel that opens an answer as a document to edit, with Word download and Save to Vault. */
export function DraftPanel({ original, edited, name, save: saveText, vaultId, sources, onClose }: Props) {
  const [text, setText] = useState(edited);
  const [opened, setOpened] = useState(0);
  const autosave = useAutosave<string | null>(saveText ?? (async () => undefined));
  const markdown = text ?? original;
  const draft = { title: draftTitle(markdown, name), markdown };
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState<{ documentId: string; filename: string } | null>(null);
  const [error, setError] = useState("");
  const [court, setCourt] = useState<Court | null>(null);
  const [asking, setAsking] = useState(false);

  function change(next: string | null) {
    setText(next);
    setSaved(null);
    autosave.change(next);
  }

  async function restore() {
    if (!(await confirmBox("Go back to the original? Your changes to this document will be deleted.", "Go back"))) return;
    change(null);
    setOpened((n) => n + 1);
  }

  async function download(layout: Court | null) {
    setBusy("word");
    setError("");
    try {
      await downloadPost("/api/docx", { ...draft, court: layout, sources }, `${draft.title}.docx`);
      if (layout !== court) setSaved(null);
      setCourt(layout);
      setAsking(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function save() {
    if (!vaultId) return;
    setBusy("save");
    setError("");
    try {
      setSaved(await api<{ documentId: string; filename: string }>(`/api/vaults/${vaultId}/drafts`, { body: { ...draft, court, sources } }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft.markdown);
    } catch {
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), COPIED_MS);
  }

  const saving = busy === "save" ? "Saving..." : "Save to Vault";
  const saveLabel = saved ? "Saved" : saving;

  return (
    <div className="draftview">
      <div className="docview-head">
        <FileText size={17} className="rp-ic" />
        <div className="t ellipsis">{draft.title}</div>
        <span className="spacer" />
        <div className="draft-actions">
          <button className="icon-btn" onClick={copy} aria-label="Copy text" title="Copy text">
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </button>
          {vaultId && (
            <button className="btn secondary sm" onClick={save} disabled={!!busy || !!saved}>
              <Archive size={14} /> {saveLabel}
            </button>
          )}
          <button className="btn sm" onClick={() => download(court)} disabled={!!busy}>
            <Download size={14} /> {busy === "word" ? "Building..." : "Download Word"}
          </button>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>
      </div>
      <div className="docview-body">
        {error && !asking && <div className="alert error">{error}</div>}
        <div className="alert info court-note" data-testid="court-note">
          <span>{court ? `Word files from this draft use ${PAPER_LABEL[court.paper].replace("Standard", "standard")}.` : "Filing this with a court?"}</span>
          <span className="draft-actions">
            {court && (
              <button
                className="btn ghost sm"
                disabled={!!busy}
                onClick={() => {
                  setCourt(null);
                  setSaved(null);
                }}
              >
                Use a plain layout
              </button>
            )}
            <button className="btn secondary sm" onClick={() => setAsking(true)} disabled={!!busy} data-testid="court-format">
              <Landmark size={14} /> {court ? "Edit" : "Court format"}
            </button>
          </span>
        </div>
        {saved && vaultId && (
          <div className="alert success">
            Saved as <Link href={`/vault/${vaultId}/documents/${saved.documentId}`}>{saved.filename}</Link>.
          </div>
        )}
        {saveText ? (
          <DraftEditor key={opened} markdown={markdown} onChange={change}>
            <span className="small muted" role="status" data-testid="draft-state">
              {STATE_LABEL[autosave.state]}
            </span>
            {autosave.state === "failed" && (
              <button className="btn ghost sm" onClick={autosave.retry}>
                Try again
              </button>
            )}
            {text !== null && (
              <button className="btn ghost sm" onClick={restore} title="Go back to Whitlock's original">
                <RotateCcw size={14} /> Original
              </button>
            )}
          </DraftEditor>
        ) : (
          <div className="draft-paper">
            <Markdown text={draft.markdown} />
          </div>
        )}
      </div>
      {asking && <CourtWizard title={draft.title} start={court} busy={busy === "word"} error={error} onFinish={(c) => void download(c)} onClose={() => { setAsking(false); setError(""); }} />}
    </div>
  );
}
