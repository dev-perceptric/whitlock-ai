"use client";

import Link from "next/link";
import { useState } from "react";
import { Archive, Check, Copy, Download, FileText, Landmark, X } from "lucide-react";
import { api, downloadPost } from "@/lib/client";
import { PAPER_LABEL, type Court } from "@/lib/court-paper";
import { CourtWizard } from "./CourtWizard";
import { Markdown } from "./Markdown";

type Draft = { title: string; markdown: string };

const COPIED_MS = 1500;

/** Side panel that shows an answer as a document, with Word download and Save to Vault. */
export function DraftPanel({ draft, vaultId, onClose }: { draft: Draft; vaultId: string | null; onClose: () => void }) {
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState<{ documentId: string; filename: string } | null>(null);
  const [error, setError] = useState("");
  const [court, setCourt] = useState<Court | null>(null);
  const [asking, setAsking] = useState(false);

  async function download(layout: Court | null) {
    setBusy("word");
    setError("");
    try {
      await downloadPost("/api/docx", { ...draft, court: layout }, `${draft.title}.docx`);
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
      setSaved(await api<{ documentId: string; filename: string }>(`/api/vaults/${vaultId}/drafts`, { body: { ...draft, court } }));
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
        <div className="draft-paper">
          <Markdown text={draft.markdown} />
        </div>
      </div>
      {asking && <CourtWizard title={draft.title} start={court} busy={busy === "word"} error={error} onFinish={(c) => void download(c)} onClose={() => { setAsking(false); setError(""); }} />}
    </div>
  );
}
