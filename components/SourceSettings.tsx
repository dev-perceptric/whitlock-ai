"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Building, FileType2, FolderSync, Globe, Landmark, Scale, ScrollText, UsersRound, type LucideIcon } from "lucide-react";
import { api } from "@/lib/client";
import { OUTSIDE, OUTSIDE_NAMES, type OutsideKey } from "@/lib/sources";

type Settings = Record<OutsideKey | "connectors" | "spaces" | "addin", boolean>;

type Note = { key: keyof Settings; text: string };

const ROWS: { key: keyof Settings; title: string; text: string }[] = [
  ...OUTSIDE.map((k) => ({ key: k, title: OUTSIDE_NAMES[k].setting, text: OUTSIDE_NAMES[k].about })),
  { key: "connectors", title: "File connectors", text: "People can link Google Drive, OneDrive, iManage and NetDocuments, bring files into Vaults, and save drafts back to iManage and NetDocuments." },
  { key: "spaces", title: "Spaces", text: "People can share work with clients and outside counsel in Spaces." },
  { key: "addin", title: "Office add-ins", text: "People can use Whitlock inside Microsoft Word and Outlook." },
];

const ICONS: Record<keyof Settings, LucideIcon> = { web: Globe, edgar: Building, caselaw: Scale, eulaw: Landmark, statutes: ScrollText, connectors: FolderSync, spaces: UsersRound, addin: FileType2 };

/** Firm-wide switches for outside sources and features. Members see them; owners and admins can change them. */
export function SourceSettings({ initial, canChange, notReady = [], notes = [] }: { initial: Settings; canChange: boolean; notReady?: Note[]; notes?: Note[] }) {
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
      <div className="toggle-grid">
      {ROWS.map((r) => {
        const Icon = ICONS[r.key];
        return (
        <label className="toggle-row" key={r.key}>
          <input type="checkbox" checked={settings[r.key]} disabled={!canChange || busy} onChange={() => flip(r.key)} aria-label={r.title} />
          <span>
            <div className="t">
              <Icon size={15} aria-hidden /> {r.title}
            </div>
            <div className="d">{r.text}</div>
            {notes.filter((n) => n.key === r.key).map((n) => <div className="d" key={n.text}>{n.text}</div>)}
            {notReady.find((n) => n.key === r.key) && <div className="d warn-text">{notReady.find((n) => n.key === r.key)?.text}</div>}
          </span>
        </label>
        );
      })}
      </div>
      {!canChange && <div className="hint">Only firm owners and admins can change these.</div>}
    </div>
  );
}
