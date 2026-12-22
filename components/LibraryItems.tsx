"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MessageSquare, Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { Drawing } from "./Drawing";
import { EmptyState } from "./EmptyState";
import { Modal } from "./Modal";
import { PromptDialog, type PromptDraft } from "./PromptDialog";

type Meta = { id: string; author: string; updated: string; canChange: boolean };
export type PromptItem = Meta & { title: string; prompt: string };
export type ColumnSetItem = Meta & { name: string; description: string; columns: string[] };

function ItemMeta({ author, updated }: { author: string; updated: string }) {
  return (
    <div className="lib-meta">
      <span>{author}</span>
      <span aria-hidden>·</span>
      <span>{updated}</span>
    </div>
  );
}

function useDelete(url: string, what: string) {
  const router = useRouter();
  const [error, setError] = useState("");
  async function remove() {
    if (!window.confirm(`Delete this ${what} from the Library?`)) return;
    try {
      await api(url, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return { remove, error };
}

function PromptCard({ p, onEdit }: { p: PromptItem; onEdit: () => void }) {
  const { remove, error } = useDelete(`/api/library/prompts/${p.id}`, "prompt");
  return (
    <div className="tile lib-card" style={{ cursor: "default" }}>
      <div className="tile-body">
        <div className="row lib-head">
          <MessageSquare size={15} className="muted" />
          <div className="tile-title">{p.title}</div>
        </div>
        <div className="small muted">{p.prompt}</div>
        <ItemMeta author={p.author} updated={p.updated} />
        {error && <div className="error-text">{error}</div>}
        <div className="lib-actions">
          <Link href={`/chat?prompt=${p.id}`} className="btn secondary sm">
            Use
          </Link>
          {p.canChange && (
            <>
              <button type="button" className="btn ghost sm" onClick={onEdit} aria-label={`Edit ${p.title}`}>
                <Pencil size={13} /> Edit
              </button>
              <button type="button" className="btn ghost sm" onClick={remove} aria-label={`Delete ${p.title}`}>
                <Trash2 size={13} /> Delete
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** The Prompts tab: saved prompts with Use, Edit and Delete, and "+ New prompt". */
export function PromptCards({ prompts }: { prompts: PromptItem[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<PromptDraft | null>(null);
  const create = (
    <button type="button" className="btn" onClick={() => setEditing({ title: "", prompt: "" })}>
      <Plus size={15} /> New prompt
    </button>
  );
  return (
    <>
      <div className="row lib-bar">
        <span className="small muted">Type / in any message box to use a saved prompt.</span>
        <span className="spacer" />
        {prompts.length > 0 && create}
      </div>
      {prompts.length === 0 && <EmptyState figure="prompt" title="No saved prompts yet" action={create} />}
      <div className="cards">
        {prompts.map((p) => (
          <PromptCard key={p.id} p={p} onEdit={() => setEditing({ id: p.id, title: p.title, prompt: p.prompt })} />
        ))}
      </div>
      {editing && (
        <PromptDialog
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
    </>
  );
}

function SetDialog({ set, onClose }: { set: ColumnSetItem; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(set.name);
  const [description, setDescription] = useState(set.description);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/api/library/column-sets/${set.id}`, { method: "PATCH", body: { name, description } });
      onClose();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Edit column set" onClose={onClose}>
      <form onSubmit={save}>
        {error && <div className="alert error">{error}</div>}
        <div className="field">
          <label htmlFor="cs-name">Name</label>
          <input id="cs-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required autoFocus />
        </div>
        <div className="field">
          <label htmlFor="cs-desc">Description (optional)</label>
          <input id="cs-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" type="submit" disabled={busy || !name.trim()}>
            {busy ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function SetCard({ s, onEdit }: { s: ColumnSetItem; onEdit: () => void }) {
  const { remove, error } = useDelete(`/api/library/column-sets/${s.id}`, "column set");
  return (
    <div className="tile lib-card" style={{ cursor: "default" }}>
      <div className="tile-thumb">
        <Drawing figure="columns" />
      </div>
      <div className="tile-body">
        <div className="tile-title">{s.name}</div>
        <div className="tile-meta">
          {s.columns.length} {s.columns.length === 1 ? "column" : "columns"}
        </div>
        {s.description && <div className="tile-desc">{s.description}</div>}
        <div className="small muted lib-cols">
          {s.columns.join(" · ")}
        </div>
        <ItemMeta author={s.author} updated={s.updated} />
        {error && <div className="error-text">{error}</div>}
        {s.canChange && (
          <div className="lib-actions">
            <button type="button" className="btn ghost sm" onClick={onEdit} aria-label={`Edit ${s.name}`}>
              <Pencil size={13} /> Edit
            </button>
            <button type="button" className="btn ghost sm" onClick={remove} aria-label={`Delete ${s.name}`}>
              <Trash2 size={13} /> Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** The Column sets tab, with Edit and Delete for the author and admins. */
export function ColumnSetCards({ sets }: { sets: ColumnSetItem[] }) {
  const [editing, setEditing] = useState<ColumnSetItem | null>(null);
  return (
    <>
      <p className="small muted" style={{ marginTop: 0 }}>
        Add a set from any review table with Add column. Save a table&apos;s columns with Save columns as a set.
      </p>
      {sets.length === 0 && <EmptyState figure="columns" title="No column sets yet" />}
      <div className="cards drawn">
        {sets.map((s) => (
          <SetCard key={s.id} s={s} onEdit={() => setEditing(s)} />
        ))}
      </div>
      {editing && <SetDialog set={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
