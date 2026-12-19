"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { api } from "@/lib/client";
import { Modal } from "./Modal";
import { MatterSelect } from "./MatterSelect";

export function NewVault({ tile = false, matterId = "" }: { tile?: boolean; matterId?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [matter, setMatter] = useState(matterId);
  const [visibility, setVisibility] = useState(matterId ? "matter" : "private");

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ id: string }>("/api/vaults", { body: Object.fromEntries(new FormData(e.currentTarget).entries()) });
      router.push(`/vault/${r.id}`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      {tile ? (
        <button className="tile new" onClick={() => setOpen(true)}>
          <Plus size={20} />
          New Vault
        </button>
      ) : (
        <button className="btn" onClick={() => setOpen(true)}>
          <Plus size={16} /> New Vault
        </button>
      )}
      {open && (
        <Modal title="New Vault" onClose={() => setOpen(false)}>
          <form onSubmit={create}>
            {error && <div className="alert error">{error}</div>}
            <div className="field">
              <label htmlFor="vault-name">Name</label>
              <input id="vault-name" name="name" type="text" required maxLength={120} placeholder="e.g. Project Atlas – Merger Agreements" autoFocus autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="vault-desc">Description (optional)</label>
              <input id="vault-desc" name="description" type="text" maxLength={500} placeholder="What is in this Vault?" autoComplete="off" />
            </div>
            <MatterSelect
              id="vault-matter"
              name="matterId"
              value={matter}
              onChange={(v) => {
                setMatter(v);
                if (!v && visibility === "matter") setVisibility("private");
              }}
            />
            <div className="field">
              <label htmlFor="vault-visibility">Who can see it</label>
              <select id="vault-visibility" name="visibility" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                <option value="private">Private: only you, people you add, and firm admins</option>
                {matter && <option value="matter">The matter team</option>}
                <option value="firm">Everyone in the firm</option>
              </select>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className="btn" type="submit" disabled={busy}>
                {busy ? "Creating..." : "Create Vault"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
