"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, FolderInput } from "lucide-react";
import { api } from "@/lib/client";
import { Select } from "./Select";
import { Panel, Wizard } from "./Wizard";

type Vault = { id: string; name: string };

/** "Save to Vault" for an SEC filing source. Saves the filing's text as a file in the chosen Vault. */
export function SaveFiling({ url, title, vaults, defaultVault }: { url: string; title: string; vaults: Vault[]; defaultVault: string | null }) {
  const [open, setOpen] = useState(false);
  const [vaultId, setVaultId] = useState(defaultVault && vaults.some((v) => v.id === defaultVault) ? defaultVault : (vaults[0]?.id ?? ""));
  const [name, setName] = useState(title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ vaultId: string; vaultName: string } | null>(null);

  async function save() {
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
      {open && saved && (
        <Panel title="Filing saved" onClose={() => setOpen(false)}>
          <div className="alert success">
            Saved to <Link href={`/vault/${saved.vaultId}`}>{saved.vaultName}</Link>. You can now ask about it and cite it like any file.
          </div>
          <div className="form-actions">
            <button type="button" className="btn" onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        </Panel>
      )}
      {open && !saved && (
        <Wizard
          title="Save filing to a Vault"
          finish="Save"
          finishing="Downloading from SEC..."
          busy={busy}
          error={error}
          onFinish={() => void save()}
          onClose={() => setOpen(false)}
          steps={[
            {
              name: "Filing",
              title: "Where should this filing go?",
              hint: "Once it's in a Vault, you can ask about it and cite it like any other file.",
              check: () => (!name.trim() ? "Please give the file a name." : !vaultId ? "Please pick a Vault." : ""),
              body: (
                <>
                  <div className="field">
                    <label htmlFor="filing-name">File name</label>
                    <input id="filing-name" type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoComplete="off" aria-required="true" />
                  </div>
                  <div className="field">
                    <label htmlFor="filing-vault">Vault</label>
                    <Select id="filing-vault" value={vaultId} onChange={setVaultId} options={vaults.map((v) => ({ value: v.id, label: v.name }))} />
                  </div>
                </>
              ),
            },
          ]}
        />
      )}
    </>
  );
}
