"use client";

import { useState } from "react";
import { BookmarkPlus } from "lucide-react";
import { api } from "@/lib/client";
import { Modal } from "./Modal";

export type PromptDraft = { id?: string; title: string; prompt: string };

const TITLE_FROM_TEXT = 60;

/** A short title made from the first line of a prompt. */
export function titleFrom(text: string): string {
  const line = text.trim().split("\n")[0] ?? "";
  return line.length > TITLE_FROM_TEXT ? `${line.slice(0, TITLE_FROM_TEXT).trimEnd()}...` : line;
}

/** Create or edit a saved prompt. With an id it edits; without one it adds to the Library. */
export function PromptDialog({ initial, onClose, onSaved }: { initial: PromptDraft; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(initial.title);
  const [prompt, setPrompt] = useState(initial.prompt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const url = initial.id ? `/api/library/prompts/${initial.id}` : "/api/library/prompts";
      await api(url, { method: initial.id ? "PATCH" : "POST", body: { title, prompt } });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title={initial.id ? "Edit prompt" : "Save prompt"} onClose={onClose}>
      <form onSubmit={save}>
        {error && <div className="alert error">{error}</div>}
        <div className="field">
          <label htmlFor="prompt-title">Title</label>
          <input id="prompt-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required autoFocus />
        </div>
        <div className="field">
          <label htmlFor="prompt-text">Prompt</label>
          <textarea id="prompt-text" value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={20000} rows={6} required />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" type="submit" disabled={busy || !title.trim() || !prompt.trim()}>
            {busy ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** The bookmark button under a sent message. */
export function SavePromptButton({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <>
      <button type="button" className="btn ghost sm" onClick={() => setOpen(true)} title="Save this prompt to the Library">
        <BookmarkPlus size={14} /> {saved ? "Saved" : "Save prompt"}
      </button>
      {open && (
        <PromptDialog
          initial={{ title: titleFrom(text), prompt: text }}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setSaved(true);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
