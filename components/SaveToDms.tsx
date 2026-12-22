"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Upload } from "lucide-react";
import { api } from "@/lib/client";

const LABEL: Record<string, string> = { imanage: "iManage", netdocuments: "NetDocuments" };

/** Save this file to iManage or NetDocuments: a new version there, or a new document in the matter's workspace. */
export function SaveToDms({ documentId, provider }: { documentId: string; provider: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ label: string; created: boolean }>(`/api/documents/${documentId}/save-to-dms`, { body: {} });
      setMsg({ ok: true, text: r.created ? `Saved as a new document: ${r.label}.` : `Saved as ${r.label}.` });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className="btn secondary" onClick={save} disabled={busy} aria-busy={busy} data-testid="save-to-dms">
        <Upload size={15} /> {busy ? "Saving..." : `Save to ${LABEL[provider] ?? provider}`}
      </button>
      {msg && (
        <div className={`alert ${msg.ok ? "success" : "error"} dms-msg`} role="status" data-testid="save-to-dms-msg">
          {msg.text}
        </div>
      )}
    </>
  );
}
