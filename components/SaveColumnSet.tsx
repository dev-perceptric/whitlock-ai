"use client";

import { useState } from "react";
import { BookmarkPlus } from "lucide-react";
import { api } from "@/lib/client";
import { Wizard } from "./Wizard";

export const setNameCheck = (name: string) => (name.trim() ? "" : "Please give the set a name, so people can find it in the Library.");

/** The name and description of a column set, for saving a new one or editing it. */
export function SetFields({ name, description, onName, onDescription }: { name: string; description: string; onName: (v: string) => void; onDescription: (v: string) => void }) {
  return (
    <>
      <div className="field">
        <label htmlFor="set-name">Name</label>
        <input id="set-name" type="text" value={name} onChange={(e) => onName(e.target.value)} maxLength={120} autoComplete="off" aria-required="true" />
      </div>
      <div className="field">
        <label htmlFor="set-desc">
          Description <span className="muted">(optional)</span>
        </label>
        <input id="set-desc" type="text" value={description} onChange={(e) => onDescription(e.target.value)} maxLength={500} autoComplete="off" />
      </div>
    </>
  );
}

/** "Save columns as a set" on a review table. The set goes to the firm's Library. */
export function SaveColumnSet({ tableId, tableName, columnCount }: { tableId: string; tableName: string; columnCount: number }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(tableName);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function save() {
    setBusy(true);
    setError("");
    try {
      await api("/api/library/column-sets", { body: { tableId, name, description } });
      setSaved(true);
      setOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn secondary"
        disabled={columnCount === 0}
        title="Save these columns to the Library so anyone in the firm can reuse them"
        onClick={() => {
          setSaved(false);
          setOpen(true);
        }}
      >
        <BookmarkPlus size={15} /> {saved ? "Saved to Library" : "Save columns as a set"}
      </button>
      {open && (
        <Wizard
          title="Save columns as a set"
          finish="Save set"
          finishing="Saving..."
          busy={busy}
          error={error}
          onFinish={() => void save()}
          onClose={() => setOpen(false)}
          steps={[
            {
              name: "Basics",
              title: "Save these columns for next time",
              hint: `This saves all ${columnCount} ${columnCount === 1 ? "column" : "columns"} to the Library. Anyone in the firm can add them to a new table.`,
              check: () => setNameCheck(name),
              body: <SetFields name={name} description={description} onName={setName} onDescription={setDescription} />,
            },
          ]}
        />
      )}
    </>
  );
}
