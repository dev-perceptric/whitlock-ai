"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { Composer, type Mode, type OutsideSources, type SendOptions } from "./Composer";

type Vault = { id: string; name: string };

/** Creates a thread, hands the first message to the thread page, and opens it. */
export function StartThread({
  vaults,
  fixedVault,
  placeholder,
  autoFocus,
  initialMode,
  allowed,
  initialText,
}: {
  vaults?: Vault[];
  fixedVault?: Vault | null;
  placeholder?: string;
  autoFocus?: boolean;
  initialMode?: Mode;
  allowed?: OutsideSources;
  initialText?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start(message: string, opts: SendOptions): Promise<boolean> {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ id: string }>("/api/chats", { body: { message, vaultId: opts.vaultId ?? "", sources: opts.sources } });
      sessionStorage.setItem(`wl-first-${r.id}`, JSON.stringify({ message, mode: opts.mode, sources: opts.sources, speed: opts.speed, plan: opts.plan, files: opts.files }));
      router.push(`/chat/${r.id}`);
      return true;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
      return false;
    }
  }

  return (
    <div>
      {error && <div className="alert error">{error}</div>}
      <Composer onSend={start} busy={busy} vaults={vaults} fixedVault={fixedVault} placeholder={placeholder} autoFocus={autoFocus} initialMode={initialMode} allowed={allowed} initialText={initialText} canPlan />
    </div>
  );
}
