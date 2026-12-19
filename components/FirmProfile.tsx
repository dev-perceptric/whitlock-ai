"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { useAction } from "./Matters";

type Profile = {
  practice_areas: string;
  jurisdictions: string;
  usual_side: string;
  industries: string;
  house_style: string;
  memory_on: boolean;
};

type Note = { id: string; text: string; source: "user" | "ai"; created_at: string };

const FIELDS: { key: keyof Omit<Profile, "memory_on">; label: string; hint: string }[] = [
  { key: "practice_areas", label: "Practice areas", hint: "e.g. M&A, commercial leases, employment" },
  { key: "jurisdictions", label: "Jurisdictions", hint: "e.g. New York, Delaware, England and Wales" },
  { key: "usual_side", label: "Side you usually act for", hint: "e.g. buyer, tenant, employer" },
  { key: "industries", label: "Client industries", hint: "e.g. software, healthcare" },
  { key: "house_style", label: "House style", hint: "e.g. US spelling, defined terms in bold, short sentences" },
];

const FIELD_MAX = 500;
const NOTE_MAX = 300;

/** Admins set how the firm works. Whitlock adds it to every AI prompt. */
export function FirmProfileForm({ profile, sides, canEdit }: { profile: Profile; sides: string[]; canEdit: boolean }) {
  const [form, setForm] = useState(profile);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const set = (key: keyof Profile, value: string | boolean) => {
    setSaved(false);
    setForm((f) => ({ ...f, [key]: value }));
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await api("/api/org/profile", { method: "PUT", body: form });
      setSaved(true);
    });
  };
  return (
    <form onSubmit={save} data-testid="firm-profile">
      {error && <div className="alert error">{error}</div>}
      {saved && <div className="alert info">Saved. New AI answers use it.</div>}
      {FIELDS.map((f) => (
        <div key={f.key} className="field">
          <label htmlFor={`fp-${f.key}`}>{f.label}</label>
          <input
            id={`fp-${f.key}`}
            type="text"
            value={form[f.key]}
            placeholder={f.hint}
            maxLength={FIELD_MAX}
            disabled={!canEdit}
            list={f.key === "usual_side" ? "side-options" : undefined}
            onChange={(e) => set(f.key, e.target.value)}
          />
        </div>
      ))}
      <datalist id="side-options">
        {sides.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <label className="check">
        <input type="checkbox" checked={form.memory_on} disabled={!canEdit} onChange={(e) => set("memory_on", e.target.checked)} /> Let people save notes
        Whitlock remembers for them
      </label>
      {canEdit && (
        <button className="btn secondary" type="submit" disabled={busy}>
          Save profile
        </button>
      )}
    </form>
  );
}

/** Which side the firm acts for in one matter. Leave it blank to use the firm's usual side. */
export function MatterSide({ matterId, side, sides, canEdit }: { matterId: string; side: string; sides: string[]; canEdit: boolean }) {
  const [value, setValue] = useState(side);
  const { busy, error, run } = useAction();
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await api(`/api/matters/${matterId}`, { method: "PATCH", body: { client_side: value } });
    });
  };
  if (!canEdit) return <span className="small muted">{side ? `Acting for the ${side}` : "Side not set"}</span>;
  return (
    <form onSubmit={save} className="side-form" data-testid="matter-side">
      <label htmlFor="matter-side" className="small">
        We act for the
      </label>
      <input id="matter-side" type="text" list="matter-side-options" value={value} placeholder="firm's usual side" onChange={(e) => setValue(e.target.value)} />
      <datalist id="matter-side-options">
        {sides.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <button className="btn secondary" type="submit" disabled={busy || value === side}>
        Save
      </button>
      {error && <span className="small error-text">{error}</span>}
    </form>
  );
}

/** A person's own notes. Nobody else sees them. */
export function MemoryCard({ notes, firmOn, mineOn }: { notes: Note[]; firmOn: boolean; mineOn: boolean }) {
  const [text, setText] = useState("");
  const { busy, error, run } = useAction();
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await api("/api/memory", { method: "POST", body: { text } });
      setText("");
    });
  };
  const remove = (id: string) =>
    run(async () => {
      await api(`/api/memory/${id}`, { method: "DELETE" });
    });
  const toggle = () =>
    run(async () => {
      await api("/api/memory", { method: "PATCH", body: { on: !mineOn } });
    });
  if (!firmOn) return <div className="muted small">Your firm has turned memory off.</div>;
  return (
    <div data-testid="memory">
      <p className="small muted">
        Whitlock adds these notes to your AI requests. Start a chat message with &quot;Remember that…&quot; to add one. Only you can see them.
      </p>
      {error && <div className="alert error">{error}</div>}
      <label className="check">
        <input type="checkbox" checked={mineOn} onChange={toggle} disabled={busy} /> Use my notes
      </label>
      {notes.length === 0 ? (
        <div className="muted small">No notes yet.</div>
      ) : (
        <ul className="plain-list">
          {notes.map((n) => (
            <li key={n.id} className="row">
              <span style={{ flex: 1 }}>{n.text}</span>
              <button className="btn ghost" type="button" aria-label="Delete note" onClick={() => remove(n.id)} disabled={busy}>
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="row">
        <input type="text" value={text} maxLength={NOTE_MAX} placeholder="e.g. I prefer short bullet summaries" aria-label="New note" onChange={(e) => setText(e.target.value)} />
        <button className="btn secondary" type="submit" disabled={busy || !text.trim() || !mineOn}>
          Add
        </button>
      </form>
    </div>
  );
}
