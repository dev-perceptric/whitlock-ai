"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, FolderInput } from "lucide-react";
import { api } from "@/lib/client";
import { Modal } from "./Modal";

type Vault = { id: string; name: string };

/** "Save to Vault" for an SEC filing source. Saves the filing's text as a file in the chosen Vault. */
export function SaveFiling({ url, title, vaults, defaultVault }: { url: string; title: string; vaults: Vault[]; defaultVault: string | null }) {
  const [open, setOpen] = useState(false);
  const [vaultId, setVaultId] = useState(defaultVault && vaults.some((v) => v.id === defaultVault) ? defaultVault : (vaults[0]?.id ?? ""));
  const [name, setName] = useState(title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ vaultId: string; vaultName: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/api/vaults/${vaultId}/filings`, { body: { url, title: name } });
      setSaved({ vaultId, vaultName: vaults.find((v) => v.id === vaultId)?.name ?? "Vault" });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="icon-btn" title="Save this filing to a Vault" aria-label={`Save ${title} to a Vault`} onClick={() => setOpen(true)}>
        {saved ? <Check size={15} /> : <FolderInput size={15} />}
      </button>
      {open && (
        <Modal title="Save filing to a Vault" onClose={() => setOpen(false)}>
          {saved ? (
            <>
              <div className="alert success">
                Saved to <Link href={`/vault/${saved.vaultId}`}>{saved.vaultName}</Link>. You can now ask about it and cite it like any file.
              </div>
              <div className="modal-actions">
                <button type="button" className="btn" onClick={() => setOpen(false)}>
                  Done
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={save}>
              {error && <div className="alert error">{error}</div>}
              <div className="field">
                <label htmlFor="filing-name">File name</label>
                <input id="filing-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} required autoFocus />
              </div>
              <div className="field">
                <label htmlFor="filing-vault">Vault</label>
                <select id="filing-vault" value={vaultId} onChange={(e) => setVaultId(e.target.value)} required>
                  {vaults.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn secondary" onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button className="btn" type="submit" disabled={busy || !vaultId || !name.trim()}>
                  {busy ? "Downloading from SEC..." : "Save"}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
