"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { api } from "@/lib/client";

/** Adds a workflow from a file another firm or team shared. */
export function ImportWorkflow() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const read = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const { id } = await api<{ id: string }>("/api/workflows/import", { body: { text: await file.text() } });
      router.push(`/workflows/${id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <>
      {error && <span className="error-text" role="alert">{error}</span>}
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        data-testid="wf-import-file"
        onChange={(e) => {
          void read(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button className="btn secondary" type="button" disabled={busy} onClick={() => input.current?.click()}>
        <FileUp size={15} /> {busy ? "Importing..." : "Import"}
      </button>
    </>
  );
}
