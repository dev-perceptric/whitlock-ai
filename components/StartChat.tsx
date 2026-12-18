"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

/** Starts a new chat (optionally tied to a Vault) and opens it. */
export function StartChat({ vaults, vaultId, placeholder }: { vaults?: { id: string; name: string }[]; vaultId?: string; placeholder?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const message = String(form.get("message") ?? "").trim();
    if (!message) return;
    setBusy(true);
    setError("");
    try {
      const res = await api<{ id: string; error?: string }>("/api/chats", {
        body: { message, vaultId: vaultId ?? form.get("vaultId") ?? "" },
      });
      router.push(`/chat/${res.id}${res.error ? `?error=${encodeURIComponent(res.error)}` : ""}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      {error && <div className="alert error">{error}</div>}
      <div className="field">
        <textarea
          name="message"
          placeholder={placeholder ?? "Ask a legal question, or ask about the files in a Vault..."}
          required
          maxLength={20000}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
          }}
        />
      </div>
      <div className="row">
        {vaults && !vaultId && (
          <select name="vaultId" defaultValue="" style={{ width: "auto", minWidth: 220 }} aria-label="Vault">
            <option value="">No Vault (general question)</option>
            {vaults.map((v) => (
              <option key={v.id} value={v.id}>
                Vault: {v.name}
              </option>
            ))}
          </select>
        )}
        <span className="spacer" />
        <span className="muted small">Ctrl/⌘ + Enter to send</span>
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Thinking..." : "Ask"}
        </button>
      </div>
    </form>
  );
}
