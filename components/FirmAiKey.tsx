"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { FirmAiView } from "@/lib/firm-ai";

/** Owner: use the firm's own Anthropic key, and say whether its Anthropic organization has zero data retention. */
export function FirmAiKey({ initial, canEdit }: { initial: FirmAiView; canEdit: boolean }) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [key, setKey] = useState("");
  const [zdr, setZdr] = useState(initial.zdr);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(method: "PUT" | "DELETE") {
    setBusy(true);
    setError("");
    try {
      const next = await api<FirmAiView>("/api/org/ai-key", { method, body: method === "PUT" ? { key, zdr } : {} });
      setView(next);
      setZdr(next.zdr);
      setKey("");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="firm-ai" data-testid="firm-ai">
      {view.broken ? (
        <div className="alert error" data-testid="firm-ai-broken">
          We can&apos;t open your firm&apos;s Anthropic key (ending <code>{view.hint}</code>), so AI is off. Your firm&apos;s work won&apos;t run on another key.{" "}
          {canEdit ? "Paste the key again below, or stop using it to run AI on Whitlock's key." : "Ask your firm's owner to add the key again."}
        </div>
      ) : view.own ? (
        <p data-testid="firm-ai-status">
          AI runs on your firm&apos;s Anthropic account (key ending <code>{view.hint}</code>). Anthropic bills your firm directly, and Whitlock&apos;s monthly AI allowance does not apply.
        </p>
      ) : (
        <p className="muted small">
          Optional. With your own key, AI runs on your firm&apos;s Anthropic account and Anthropic bills you directly. Use this if your firm has its own terms with Anthropic, such as zero data retention.
        </p>
      )}
      <p className="small" data-testid="firm-ai-retention">
        Data retention: <b>{retentionText(view)}</b>
      </p>
      {canEdit ? (
        <>
          <div className="row">
            <input
              type="password"
              autoComplete="off"
              placeholder={view.own ? "Paste a new key to replace it" : "sk-ant-..."}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              aria-label="Anthropic API key"
              data-testid="firm-ai-key"
              className="grow"
            />
          </div>
          <label className="check">
            <input type="checkbox" checked={zdr} onChange={(e) => setZdr(e.target.checked)} data-testid="firm-ai-zdr" /> Our Anthropic organization has a zero data retention agreement
          </label>
          <div className="row">
            <button type="button" className="btn" onClick={() => save("PUT")} disabled={busy || (!key && !view.own)} data-testid="firm-ai-save">
              {busy ? "Checking..." : "Save"}
            </button>
            {view.own && (
              <button type="button" className="btn secondary" onClick={() => save("DELETE")} disabled={busy} data-testid="firm-ai-remove">
                Stop using our key
              </button>
            )}
          </div>
          {error && <div className="alert error">{error}</div>}
        </>
      ) : (
        <p className="muted small">Only the firm owner can change this.</p>
      )}
    </div>
  );
}

function retentionText(v: FirmAiView): string {
  if (v.own) return v.zdr ? "zero data retention, under your firm's agreement with Anthropic" : "your firm's standard terms with Anthropic";
  return v.serverZdr ? "zero data retention, under Whitlock's agreement with Anthropic" : "Anthropic's standard commercial terms (not used for training)";
}
