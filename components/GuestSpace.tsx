"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { LogOut, Send, Upload } from "lucide-react";
import { GUEST_UPLOAD_MAX, tooManyFiles } from "@/lib/guest-limits";
import { Markdown } from "./Markdown";

type Asked = { id: string; question: string; answer: string; sources: { n: number; filename: string; page: number }[] };

/** Guest pages call the guest API. A 401 means the guest was signed out or revoked. */
async function guestApi<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status}).`);
  return data as T;
}

export function GuestAsk({ spaceId, canAsk, asked }: { spaceId: string; canAsk: boolean; asked: Asked[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const question = String(new FormData(form).get("question") ?? "");
    setBusy(true);
    setError("");
    try {
      await guestApi(`/api/guest/ask?space=${spaceId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) });
      form.reset();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (!canAsk) return <div className="muted small">Questions open once files are shared here.</div>;
  return (
    <div data-testid="guest-ask">
      <form onSubmit={submit} className="row matter-add">
        <input name="question" type="text" required maxLength={4000} placeholder="e.g. When does the lease end?" aria-label="Your question" autoComplete="off" />
        <button className="btn sm" type="submit" disabled={busy}>
          <Send size={14} /> {busy ? "Thinking..." : "Ask"}
        </button>
      </form>
      <p className="muted small">Answers come only from the files shared in this Space.</p>
      {error && <div className="alert error">{error}</div>}
      {asked.map((q) => (
        <div key={q.id} className="guest-answer">
          <div className="guest-msg-user">{q.question}</div>
          <div className="guest-msg-ai">
            <Markdown text={q.answer} />
            {q.sources.length > 0 && (
              <div className="dim small guest-sources">
                Sources: {Array.from(new Set(q.sources.map((s) => s.filename))).join(", ")}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function GuestUpload({ spaceId }: { spaceId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    if (files.length > GUEST_UPLOAD_MAX) {
      setNote("");
      setError(tooManyFiles(files.length));
      if (input.current) input.current.value = "";
      return;
    }
    const form = new FormData();
    Array.from(files).forEach((f) => form.append("files", f));
    setBusy(true);
    setError("");
    setNote("");
    try {
      const r = await guestApi<{ uploads: { filename: string }[] }>(`/api/guest/uploads?space=${spaceId}`, { method: "POST", body: form });
      setNote(`Sent: ${r.uploads.map((u) => u.filename).join(", ")}`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div>
      <input ref={input} type="file" multiple hidden accept=".pdf,.docx,.xlsx,.pptx,.txt,.md" data-testid="guest-file-input" onChange={(e) => upload(e.target.files)} />
      <button className="btn secondary sm" onClick={() => input.current?.click()} disabled={busy}>
        <Upload size={14} /> {busy ? "Uploading..." : "Upload files"}
      </button>
      <p className="muted small">PDF, Word, text or Markdown, up to 25 MB each and {GUEST_UPLOAD_MAX} files at a time. The firm reviews them before they are filed.</p>
      {note && <div className="alert small">{note}</div>}
      {error && <div className="alert error">{error}</div>}
    </div>
  );
}

export function GuestSignOut({ spaceId }: { spaceId: string }) {
  const router = useRouter();
  const out = async () => {
    await fetch(`/api/guest/logout?space=${spaceId}`, { method: "POST" });
    router.push("/invite/signed-out");
  };
  return (
    <button className="btn ghost sm" onClick={out}>
      <LogOut size={14} /> Sign out
    </button>
  );
}
