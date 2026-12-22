"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BookMarked, Copy, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { EmptyState } from "./EmptyState";
import { Modal } from "./Modal";

export type ClauseItem = {
  id: string;
  name: string;
  kind: string;
  notes: string;
  body: string;
  source_document_id: string | null;
  source: string | null;
  source_vault_id: string | null;
  author: string;
  updated: string;
  canChange: boolean;
};
type Draft = { id?: string; name: string; kind: string; notes: string; body: string; sourceDocumentId?: string | null };

const PREVIEW = 320;

/** Add or change a clause. */
export function ClauseDialog({ initial, kinds, onClose, onSaved }: { initial: Draft; kinds: string[]; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setD({ ...d, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (d.id) await api(`/api/clauses/${d.id}`, { method: "PATCH", body: d });
      else await api("/api/clauses", { body: d });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title={d.id ? "Edit clause" : "Save a clause"} onClose={onClose}>
      <form onSubmit={save} data-testid="clause-form">
        {error && <div className="alert error">{error}</div>}
        <div className="field">
          <label htmlFor="cl-name">Name</label>
          <input id="cl-name" value={d.name} onChange={set("name")} maxLength={120} required autoFocus placeholder="Mutual limitation of liability (1x fees)" />
        </div>
        <div className="field">
          <label htmlFor="cl-kind">Type</label>
          <input id="cl-kind" value={d.kind} onChange={set("kind")} maxLength={60} list="clause-kinds" placeholder="Limitation of liability" />
          <datalist id="clause-kinds">
            {kinds.map((k) => (
              <option key={k} value={k} />
            ))}
          </datalist>
        </div>
        <div className="field">
          <label htmlFor="cl-notes">When to use it</label>
          <textarea id="cl-notes" value={d.notes} onChange={set("notes")} maxLength={1000} rows={2} placeholder="Our first offer on vendor-side MSAs. Fall back to 2x for large deals." />
        </div>
        <div className="field">
          <label htmlFor="cl-body">Clause text</label>
          <textarea id="cl-body" value={d.body} onChange={set("body")} maxLength={20000} rows={8} required />
        </div>
        <div className="row">
          <span className="spacer" />
          <button type="button" className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={busy}>
            {busy ? "Saving..." : "Save clause"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ClauseCard({ c, onEdit }: { c: ClauseItem; onEdit: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    if (!window.confirm(`Delete the clause "${c.name}"?`)) return;
    try {
      await api(`/api/clauses/${c.id}`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function copy() {
    await navigator.clipboard.writeText(c.body);
    setCopied(true);
  }
  const long = c.body.length > PREVIEW;
  return (
    <div className="tile lib-card clause-card" id={`clause-${c.id}`} data-testid="clause-card" style={{ cursor: "default" }}>
      <div className="tile-body">
        <div className="row lib-head">
          <BookMarked size={15} className="muted" />
          <div className="tile-title">{c.name}</div>
        </div>
        {c.kind && <span className="pill">{c.kind}</span>}
        {c.notes && <div className="small">{c.notes}</div>}
        <div className="clause-body small muted">{open || !long ? c.body : `${c.body.slice(0, PREVIEW)}...`}</div>
        {long && (
          <button type="button" className="link small" onClick={() => setOpen(!open)}>
            {open ? "Show less" : "Show all"}
          </button>
        )}
        <div className="lib-meta">
          <span>{c.author}</span>
          <span aria-hidden>·</span>
          <span>{c.updated}</span>
          {c.source && c.source_document_id && c.source_vault_id && (
            <>
              <span aria-hidden>·</span>
              <Link href={`/vault/${c.source_vault_id}/documents/${c.source_document_id}`}>From {c.source}</Link>
            </>
          )}
        </div>
        {error && <div className="error-text">{error}</div>}
        <div className="lib-actions">
          <button type="button" className="btn secondary sm" onClick={copy}>
            <Copy size={13} /> {copied ? "Copied" : "Copy"}
          </button>
          {c.canChange && (
            <>
              <button type="button" className="btn ghost sm" onClick={onEdit} aria-label={`Edit ${c.name}`}>
                <Pencil size={13} /> Edit
              </button>
              <button type="button" className="btn ghost sm" onClick={remove} aria-label={`Delete ${c.name}`}>
                <Trash2 size={13} /> Delete
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** The Clauses tab of the Library. */
export function ClauseLibrary({ clauses, q }: { clauses: ClauseItem[]; q: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [query, setQuery] = useState(q);
  const kinds = Array.from(new Set(clauses.map((c) => c.kind).filter(Boolean))).sort();
  const bare = !clauses.length && !q;
  const create = (
    <button type="button" className="btn" onClick={() => setEditing({ name: "", kind: "", notes: "", body: "" })} data-testid="clause-new">
      <Plus size={15} /> New clause
    </button>
  );
  return (
    <>
      {!bare && (
        <div className="row lib-bar">
          <form
            className="row clause-search"
            onSubmit={(e) => {
              e.preventDefault();
              router.push(`/library?tab=clauses${query.trim() ? `&q=${encodeURIComponent(query.trim())}` : ""}`);
            }}
          >
            <Search size={15} className="muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search clauses" aria-label="Search clauses" data-testid="clause-search" />
          </form>
          <span className="spacer" />
          {create}
        </div>
      )}
      <p className="small muted">Clauses saved from the firm&apos;s documents. Ask for them in chat (&quot;use our clause library&quot;), or insert one in Word, where it takes on that document&apos;s defined terms.</p>
      {clauses.length === 0 && (
        <EmptyState figure="clause" title={q ? "No clause matched" : "No saved clauses yet"} action={bare && create}>
          {!q && "Select text in a file and choose Save as clause, or add one here."}
        </EmptyState>
      )}
      <div className="cards">
        {clauses.map((c) => (
          <ClauseCard key={c.id} c={c} onEdit={() => setEditing({ id: c.id, name: c.name, kind: c.kind, notes: c.notes, body: c.body })} />
        ))}
      </div>
      {editing && (
        <ClauseDialog
          initial={editing}
          kinds={kinds}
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

/** On a file: save the selected text as a clause. */
export function SaveClauseButton({ documentId }: { documentId: string }) {
  const [editing, setEditing] = useState<Draft | null>(null);
  const [saved, setSaved] = useState(false);
  function start() {
    const picked = window.getSelection()?.toString().trim() ?? "";
    setSaved(false);
    setEditing({ name: "", kind: "", notes: "", body: picked, sourceDocumentId: documentId });
  }
  return (
    <>
      <button type="button" className="btn secondary" onClick={start} data-testid="save-clause" title="Select text in the file first">
        <BookMarked size={15} /> {saved ? "Saved to clauses" : "Save as clause"}
      </button>
      {editing && (
        <ClauseDialog
          initial={editing}
          kinds={[]}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setSaved(true);
          }}
        />
      )}
    </>
  );
}
