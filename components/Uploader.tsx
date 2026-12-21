"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api } from "@/lib/client";
import { Icon } from "./Icon";

type Result = { filename: string; ok: boolean; error?: string };

export function Uploader({ vaultId, compact = false, label = "Upload records" }: { vaultId: string; compact?: boolean; label?: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [error, setError] = useState("");

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError("");
    setResults([]);
    const form = new FormData();
    Array.from(files).forEach((f) => form.append("files", f));
    try {
      const res = await api<{ results: Result[] }>(`/api/vaults/${vaultId}/documents`, { form });
      setResults(res.results);
      const failed = res.results.filter((r) => !r.ok);
      if (compact && failed.length) window.alert(failed.map((r) => `${r.filename}: ${r.error}`).join("\n"));
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  if (compact) {
    return (
      <>
        <button className="btn secondary" onClick={() => input.current?.click()} disabled={busy}>
          <Icon name="upload" />
          {busy ? "Uploading..." : label}
        </button>
        <input
          ref={input}
          type="file"
          multiple
          accept=".pdf,.docx,.txt,.md"
          style={{ display: "none" }}
          onChange={(e) => upload(e.target.files)}
          data-testid="file-input"
          aria-label={label}
        />
        {error && <span className="small" style={{ color: "var(--danger)" }}>{error}</span>}
      </>
    );
  }

  return (
    <div>
      <div
        className="empty"
        style={{ cursor: "pointer", background: "var(--panel)" }}
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          upload(e.dataTransfer.files);
        }}
      >
        {busy ? "Uploading and reading files..." : "Drop files here or click to upload (PDF, DOCX, TXT, MD; up to 25 MB each)"}
        <input
          ref={input}
          type="file"
          multiple
          accept=".pdf,.docx,.txt,.md"
          style={{ display: "none" }}
          onChange={(e) => upload(e.target.files)}
          data-testid="file-input"
        />
      </div>
      {error && <div className="alert error" style={{ marginTop: 10 }}>{error}</div>}
      {results.some((r) => !r.ok) && (
        <div className="alert error" style={{ marginTop: 10 }}>
          {results
            .filter((r) => !r.ok)
            .map((r) => (
              <div key={r.filename}>
                {r.filename}: {r.error}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
