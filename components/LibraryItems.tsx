"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronRight, Clock, MessageSquareText, Pencil, Play, Plus, Trash2, UserRound } from "lucide-react";
import { api } from "@/lib/client";
import { Drawing } from "./Drawing";
import { EmptyState } from "./EmptyState";
import { confirmBox } from "./Confirm";
import { Meta, MetaItem } from "./Meta";
import { SetFields, setNameCheck } from "./SaveColumnSet";
import { Wizard } from "./Wizard";
import { PromptDialog, type PromptDraft } from "./PromptDialog";

type Item = { id: string; author: string; updated: string; canChange: boolean };
export type PromptItem = Item & { title: string; prompt: string };
export type ColumnSetItem = Item & { name: string; description: string; columns: string[] };

/** Who made it and when. Something that came with Whitlock has no date worth showing. */
export function ItemMeta({ author, updated, children }: { author: string; updated: string; children?: React.ReactNode }) {
  return (
    <Meta className="lib-meta">
      <MetaItem icon={UserRound} label="Added by">
        {author}
      </MetaItem>
      {updated && (
        <MetaItem icon={Clock} label="Last changed">
          {updated}
        </MetaItem>
      )}
      {children}
    </Meta>
  );
}

/** The small Edit and Delete buttons on a Library card. */
export function ItemTools({ name, onEdit, onDelete }: { name: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <>
      <button type="button" className="icon-btn" onClick={onEdit} aria-label={`Edit ${name}`} title="Edit">
        <Pencil size={14} />
      </button>
      <button type="button" className="icon-btn" onClick={onDelete} aria-label={`Delete ${name}`} title="Delete">
        <Trash2 size={14} />
      </button>
    </>
  );
}

function useDelete(url: string, what: string) {
  const router = useRouter();
  const [error, setError] = useState("");
  async function remove() {
    if (!(await confirmBox(`Delete this ${what} from the Library?`, "Delete"))) return;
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
          <MessageSquareText size={15} className="muted" />
          <div className="tile-title">{p.title}</div>
          <span className="spacer" />
          {p.canChange && <ItemTools name={p.title} onEdit={onEdit} onDelete={() => void remove()} />}
        </div>
        <div className="small muted lib-text">{p.prompt}</div>
        {error && <div className="error-text">{error}</div>}
        <div className="row lib-foot">
          <ItemMeta author={p.author} updated={p.updated} />
          <span className="spacer" />
          <Link href={`/chat?prompt=${p.id}`} className="btn secondary sm">
            <Play size={13} /> Use
          </Link>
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
      {prompts.length > 0 && (
        <div className="row lib-bar">
          <span className="lib-hint">Type / in any message box to use one.</span>
          <span className="spacer" />
          {create}
        </div>
      )}
      {prompts.length === 0 && (
        <EmptyState figure="prompt" title="No saved prompts yet" action={create}>
          Save a question once, then type / in any message box to use it again.
        </EmptyState>
      )}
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

  async function save() {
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
    <Wizard
      title="Edit column set"
      finish="Save"
      finishing="Saving..."
      busy={busy}
      error={error}
      onFinish={() => void save()}
      onClose={onClose}
      steps={[{ name: "Basics", title: "Edit column set", check: () => setNameCheck(name), body: <SetFields name={name} description={description} onName={setName} onDescription={setDescription} /> }]}
    />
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
        <div className="row lib-head">
          <div className="tile-title">{s.name}</div>
          <span className="spacer" />
          {s.canChange && <ItemTools name={s.name} onEdit={onEdit} onDelete={() => void remove()} />}
        </div>
        {s.description && <div className="tile-desc">{s.description}</div>}
        <details className="lib-cols">
          <summary>
            <ChevronRight size={13} aria-hidden /> {s.columns.length} {s.columns.length === 1 ? "column" : "columns"}
          </summary>
          <ul>
            {s.columns.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </details>
        <ItemMeta author={s.author} updated={s.updated} />
        {error && <div className="error-text">{error}</div>}
      </div>
    </div>
  );
}

/** The Column sets tab, with Edit and Delete for the author and admins. */
export function ColumnSetCards({ sets }: { sets: ColumnSetItem[] }) {
  const [editing, setEditing] = useState<ColumnSetItem | null>(null);
  return (
    <>
      {sets.length > 0 && <p className="lib-hint">Use one in any review table with Add column. To make your own, save a table&apos;s columns as a set.</p>}
      {sets.length === 0 && (
        <EmptyState figure="columns" title="No column sets yet">
          Open a review table and save its columns as a set, so the next table starts ready.
        </EmptyState>
      )}
      <div className="cards drawn four">
        {sets.map((s) => (
          <SetCard key={s.id} s={s} onEdit={() => setEditing(s)} />
        ))}
      </div>
      {editing && <SetDialog set={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
