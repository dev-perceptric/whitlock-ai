"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

type Settings = { web: boolean; edgar: boolean; connectors: boolean; spaces: boolean; addin: boolean };

const ROWS: { key: keyof Settings; title: string; text: string }[] = [
  { key: "web", title: "Web search", text: "Threads can search the public web and cite the pages they use." },
  { key: "edgar", title: "SEC filings (EDGAR)", text: "Threads can search and read public company filings from the SEC, and save them to a Vault." },
  { key: "connectors", title: "Google Drive and OneDrive", text: "People can link their drive accounts and bring files into Vaults." },
  { key: "spaces", title: "Spaces", text: "People can share work with clients and outside counsel in Spaces." },
  { key: "addin", title: "Word add-in", text: "People can use Whitlock inside Microsoft Word." },
];

/** Firm-wide switches for outside sources and features. Members see them; owners and admins can change them. */
export function SourceSettings({ initial, canChange }: { initial: Settings; canChange: boolean }) {
  const router = useRouter();
  const [settings, setSettings] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function flip(key: keyof Settings) {
    const next = { ...settings, [key]: !settings[key] };
    setBusy(true);
    setError("");
    try {
      setSettings(await api<Settings>("/api/org/settings", { method: "PATCH", body: next }));
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {error && <div className="alert error">{error}</div>}
      {ROWS.map((r) => (
        <label className="toggle-row" key={r.key}>
          <input type="checkbox" checked={settings[r.key]} disabled={!canChange || busy} onChange={() => flip(r.key)} aria-label={r.title} />
          <span>
            <div className="t">{r.title}</div>
            <div className="d">{r.text}</div>
          </span>
        </label>
      ))}
      {!canChange && <div className="hint">Only firm owners and admins can change these.</div>}
    </div>
  );
}
