"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ListChecks } from "lucide-react";
import { api } from "@/lib/client";

const ICON = 15;

/** Starts the due diligence memo plan on this Vault. The plan waits for approval in a new thread. */
export function DdMemoButton({ vaultId }: { vaultId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ chatId: string }>(`/api/vaults/${vaultId}/dd-memo`, { body: {} });
      router.push(`/chat/${r.chatId}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <button className="btn secondary" onClick={start} disabled={busy} aria-busy={busy} title="Plan, review table and memo with citations">
        <ListChecks size={ICON} /> {busy ? "Planning..." : "Due diligence memo"}
      </button>
      {error && <span className="small warn-text">{error}</span>}
    </>
  );
}
