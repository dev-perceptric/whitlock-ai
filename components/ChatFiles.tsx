"use client";

import { useEffect, useRef, useState } from "react";
import { CornerDownRight, TriangleAlert, X } from "lucide-react";
import { api } from "@/lib/client";
import type { ChatFile } from "@/lib/chat-answer";
import { FileIcon } from "./FileIcon";

const MAX_FILES = 10;
const POLL_MS = 2500;
export const CHAT_ACCEPT = ".pdf,.docx,.xlsx,.pptx,.txt,.md,.eml,.msg";

type State = ChatFile & { status: string };
export type Attached = { key: string; name: string; file?: State; error?: string };

/** Files being attached to the message in the box: uploaded as soon as they are picked. */
export function useAttachments(vaultId: string | null, start: ChatFile[] = []) {
  const [items, setItems] = useState<Attached[]>(() => start.map((f) => ({ key: f.id, name: f.name, file: { ...f, status: "ready" } })));
  const [note, setNote] = useState("");
  const count = useRef(0);

  const patch = (key: string, next: Partial<Attached>) => setItems((all) => all.map((a) => (a.key === key ? { ...a, ...next } : a)));

  async function send(key: string, file: File) {
    const form = new FormData();
    form.append("file", file);
    form.append("vaultId", vaultId ?? "");
    try {
      const r = await api<{ file: State }>("/api/chats/files", { form });
      patch(key, { file: r.file, ...(r.file.status === "failed" && { error: "This file could not be read." }) });
    } catch (e) {
      patch(key, { error: (e as Error).message });
    }
  }

  function add(files: File[]) {
    const room = Math.max(0, MAX_FILES - items.length);
    setNote(files.length > room ? `You can attach up to ${MAX_FILES} files to one message.` : "");
    const fresh = files.slice(0, room).map((file) => ({ key: `n${count.current++}`, file }));
    setItems((all) => [...all, ...fresh.map((f) => ({ key: f.key, name: f.file.name }))]);
    fresh.forEach((f) => send(f.key, f.file));
  }

  // A scan is read in the background, so ask now and then until it is done.
  const reading = items.filter((a) => a.file?.status === "processing").map((a) => a.file!.id).join(",");
  useEffect(() => {
    if (!reading) return;
    const t = setInterval(async () => {
      const r = await api<{ files: State[] }>(`/api/chats/files?ids=${reading}`).catch(() => null);
      r?.files.forEach((f) => setItems((all) => all.map((a) => (a.file?.id === f.id ? { ...a, file: f, ...(f.status === "failed" && { error: "This file could not be read." }) } : a))));
    }, POLL_MS);
    return () => clearInterval(t);
  }, [reading]);

  return {
    items,
    note,
    add,
    remove: (key: string) => setItems((all) => all.filter((a) => a.key !== key)),
    clear: () => setItems([]),
    ready: items.flatMap((a) => (a.file?.status === "ready" ? [{ id: a.file.id, name: a.file.name, vaultId: a.file.vaultId }] : [])),
    /** A file is still uploading, being read, or needs attention, so the message has to wait. */
    waiting: items.some((a) => a.error || a.file?.status !== "ready"),
  };
}

/** The attached files above the message box, each with a remove button. */
export function AttachedFiles({ items, note, onRemove }: { items: Attached[]; note: string; onRemove: (key: string) => void }) {
  if (!items.length && !note) return null;
  return (
    <div className="attached" data-testid="attached">
      {items.map((a) => (
        <span key={a.key} className={`chip file-chip ${a.error ? "bad" : ""}`} title={a.error ?? a.name}>
          {a.error ? <TriangleAlert size={13} /> : a.file?.status === "ready" ? <FileIcon name={a.name} /> : <span className="spin" />}
          <span className="ellipsis">{a.name}</span>
          {!a.error && a.file?.status !== "ready" && <span className="muted small">{a.file ? "Reading the scan" : "Uploading"}</span>}
          <button type="button" aria-label={`Remove ${a.name}`} onClick={() => onRemove(a.key)}>
            <X size={13} />
          </button>
        </span>
      ))}
      {items.filter((a) => a.error).map((a) => (
        <div key={a.key} className="error-text small" role="alert">
          {a.error}
        </div>
      ))}
      {note && <div className="error-text small">{note}</div>}
    </div>
  );
}

/** Part of an answer that a question is about. */
export function QuotedPart({ text, onRemove }: { text: string; onRemove?: () => void }) {
  return (
    <div className="quoted" data-testid="quoted">
      <CornerDownRight size={14} />
      <span>{text}</span>
      {onRemove && (
        <button type="button" className="icon-btn" aria-label="Remove the selected text" onClick={onRemove}>
          <X size={13} />
        </button>
      )}
    </div>
  );
}
