"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { sendVersion } from "@/lib/send-file";

const ACCEPT = ".pdf,.docx,.xlsx,.pptx,.txt,.md";

/** "Upload new version" for one file. Small shows an icon button for table rows. */
export function NewVersion({ documentId, filename, small = false }: { documentId: string; filename: string; small?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function upload(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setBusy("Starting...");
    setError("");
    try {
      await sendVersion(documentId, file, setBusy);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
      if (input.current) input.current.value = "";
    }
  }

  const label = `Upload a new version of ${filename}`;
  return (
    <>
      <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => upload(e.target.files)} data-testid={`version-input-${documentId}`} />
      {small && (
        <button type="button" className="icon-btn" title="Upload new version" aria-label={label} disabled={!!busy} onClick={() => input.current?.click()}>
          {busy ? <span className="spin" /> : <FileUp size={15} />}
        </button>
      )}
      {!small && (
        <button type="button" className="btn secondary" aria-label={label} disabled={!!busy} aria-busy={!!busy} onClick={() => input.current?.click()}>
          <FileUp size={15} /> {busy || "Upload new version"}
        </button>
      )}
      {error && (
        <span className="error-text" role="alert">
          {error}
        </span>
      )}
    </>
  );
}
