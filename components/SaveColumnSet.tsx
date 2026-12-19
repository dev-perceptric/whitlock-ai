"use client";

import { useState } from "react";
import { BookmarkPlus } from "lucide-react";
import { api } from "@/lib/client";
import { Modal } from "./Modal";

/** "Save columns as a set" on a review table. The set goes to the firm's Library. */
export function SaveColumnSet({ tableId, tableName, columnCount }: { tableId: string; tableName: string; columnCount: number }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(tableName);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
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
        <Modal title="Save columns as a set" onClose={() => setOpen(false)}>
          <form onSubmit={save}>
            <p className="small muted" style={{ marginTop: 0 }}>
              Saves all {columnCount} {columnCount === 1 ? "column" : "columns"} to the Library. Anyone in the firm can add them to a new table.
            </p>
            <div className="field">
              <label htmlFor="set-name">Name</label>
              <input id="set-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required autoFocus />
            </div>
            <div className="field">
              <label htmlFor="set-desc">Description (optional)</label>
              <input id="set-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
            </div>
            {error && <div className="alert error">{error}</div>}
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className="btn" type="submit" disabled={busy || !name.trim()}>
                {busy ? "Saving..." : "Save set"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
