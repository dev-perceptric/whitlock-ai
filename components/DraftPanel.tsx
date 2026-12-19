"use client";

import Link from "next/link";
import { useState } from "react";
import { Archive, Check, Copy, Download, FileText, X } from "lucide-react";
import { api, downloadPost } from "@/lib/client";
import { Markdown } from "./Markdown";

type Draft = { title: string; markdown: string };

const COPIED_MS = 1500;

/** Side panel that shows an answer as a document, with Word download and Save to Vault. */
export function DraftPanel({ draft, vaultId, onClose }: { draft: Draft; vaultId: string | null; onClose: () => void }) {
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState<{ documentId: string; filename: string } | null>(null);
  const [error, setError] = useState("");

  async function download() {
    setBusy("word");
    setError("");
    try {
      await downloadPost("/api/docx", draft, `${draft.title}.docx`);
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
      setSaved(await api<{ documentId: string; filename: string }>(`/api/vaults/${vaultId}/drafts`, { body: draft }));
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
          <button className="btn sm" onClick={download} disabled={!!busy}>
            <Download size={14} /> {busy === "word" ? "Building..." : "Download Word"}
          </button>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>
      </div>
      <div className="docview-body">
        {error && <div className="alert error">{error}</div>}
        {saved && vaultId && (
          <div className="alert success">
            Saved as <Link href={`/vault/${vaultId}/documents/${saved.documentId}`}>{saved.filename}</Link>.
          </div>
        )}
        <div className="draft-paper">
          <Markdown text={draft.markdown} />
        </div>
      </div>
    </div>
  );
}
