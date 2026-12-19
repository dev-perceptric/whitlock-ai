"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { api, downloadPost } from "@/lib/client";
import { LANGUAGES } from "@/lib/languages";
import { Modal } from "./Modal";

function LanguagePick({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Translate into" data-testid={id} className="lang-pick">
      {Object.entries(LANGUAGES).map(([code, name]) => (
        <option key={code} value={code}>
          {name}
        </option>
      ))}
    </select>
  );
}

/** Translate a passage in place: an answer in a thread, or a quote from a source. */
export function TranslateText({ text, small = false }: { text: string; small?: boolean }) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("en");
  const [out, setOut] = useState<{ text: string; language: string; demo: boolean } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    setError("");
    try {
      setOut(await api<{ text: string; language: string; demo: boolean }>("/api/translate", { body: { text, to } }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!open) {
    return (
      <button type="button" className={`btn ghost ${small ? "sm" : ""}`} onClick={() => setOpen(true)} data-testid="translate-text" title="Translate">
        <Languages size={14} /> Translate
      </button>
    );
  }
  return (
    <div className="translate-box" data-testid="translate-box">
      <div className="row">
        <LanguagePick value={to} onChange={setTo} id="translate-lang" />
        <button type="button" className="btn secondary sm" onClick={run} disabled={busy} data-testid="translate-go">
          {busy ? "Translating..." : "Translate"}
        </button>
        <button type="button" className="btn ghost sm" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>
      {error && <div className="alert error">{error}</div>}
      {out && (
        <div className="translate-out" data-testid="translate-out">
          <div className="small muted">
            {out.language} translation{out.demo ? " (demo glossary, no AI key set)" : ""}. Check the original before you rely on it.
          </div>
          <div className="translate-text">{out.text}</div>
        </div>
      )}
    </div>
  );
}

/** Translate a whole document into a Word file that keeps its headings and numbering. */
export function TranslateDocument({ documentId, filename, canEdit }: { documentId: string; filename: string; canEdit: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("en");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ documentId: string; filename: string; demo: boolean } | null>(null);
  async function act(save: boolean) {
    setBusy(true);
    setError("");
    try {
      if (!save) {
        await downloadPost(`/api/documents/${documentId}/translate`, { to }, `${filename} (${LANGUAGES[to]}).docx`);
        return;
      }
      setSaved(await api<{ documentId: string; filename: string; demo: boolean }>(`/api/documents/${documentId}/translate`, { body: { to, save: true } }));
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className="btn secondary" onClick={() => setOpen(true)} data-testid="translate-doc">
        <Languages size={15} /> Translate
      </button>
      {open && (
        <Modal title="Translate document" onClose={() => setOpen(false)}>
          <p className="small muted">Makes a Word copy in the language you pick. Word files keep their headings, numbering and tables.</p>
          <div className="row">
            <LanguagePick value={to} onChange={setTo} id="translate-doc-lang" />
            {canEdit && (
              <button type="button" className="btn" onClick={() => act(true)} disabled={busy} data-testid="translate-save">
                {busy ? "Translating..." : "Save to this Vault"}
              </button>
            )}
            <button type="button" className="btn secondary" onClick={() => act(false)} disabled={busy} data-testid="translate-download">
              Download
            </button>
          </div>
          {error && <div className="alert error">{error}</div>}
          {saved && (
            <p data-testid="translate-saved">
              Saved as <b>{saved.filename}</b>
              {saved.demo ? " (demo glossary, no AI key set)" : ""}.
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
