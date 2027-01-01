"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ChevronRight, CloudDownload, FileText, Folder, RefreshCw, Search } from "lucide-react";
import { api, formatDate } from "@/lib/client";
import { Panel } from "./Wizard";
import { Select } from "./Select";
import { confirmBox } from "./Confirm";

type Provider = "google" | "microsoft" | "imanage" | "netdocuments";
type Connection = {
  id: string;
  provider: Provider;
  account_email: string;
  account_name: string;
  status: string;
  last_error: string | null;
  last_sync_at: string | null;
  files: number;
};
type Item = { id: string; name: string; folder: boolean; size: number; modified: string; importable: boolean };
type Result = { id: string; filename: string; ok: boolean; error?: string };

const LABEL: Record<Provider, string> = { google: "Google Drive", microsoft: "Microsoft 365", imanage: "iManage Work", netdocuments: "NetDocuments" };
const DETAIL: Record<Provider, string> = {
  google: "Import files you pick from Google Drive. Google Docs come in as Word files.",
  microsoft: "Browse OneDrive and SharePoint and import files.",
  imanage: "Browse workspaces, import files, and save drafts back as new versions.",
  netdocuments: "Browse cabinets and workspaces, import files, and save drafts back as new versions.",
};
const BROWSE_LABEL: Record<Provider, string> = { google: "Google Drive", microsoft: "OneDrive", imanage: "iManage", netdocuments: "NetDocuments" };
const KB = 1024;
const MB = KB * KB;

function size(bytes: number): string {
  if (!bytes) return "";
  return bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / KB))} KB`;
}

function useConnections() {
  const [data, setData] = useState<{ connections: Connection[]; available: Provider[] } | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setData(await api<{ connections: Connection[]; available: Provider[] }>("/api/connections"));
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  return { data, error, load };
}

/** Settings card: connect, check and disconnect Google Drive and Microsoft 365. */
export function ConnectedAccounts({ notice, problem }: { notice: string; problem: string }) {
  const { data, error, load } = useConnections();
  const [msg, setMsg] = useState("");

  async function remove(c: Connection) {
    const what = c.files === 1 ? "1 imported file stays" : `${c.files} imported files stay`;
    if (!(await confirmBox(`Disconnect ${LABEL[c.provider]} (${c.account_email})? ${what} in Whitlock but stops syncing.`, "Disconnect"))) return;
    try {
      await api(`/api/connections/${c.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  async function syncNow(c: Connection) {
    try {
      await api(`/api/connections/${c.id}/sync`, { body: {} });
      setMsg("Checking for new versions. Changed files show up as new versions in a minute or two.");
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  if (!data) return <p className="muted">{error || "Loading..."}</p>;
  const providers: Provider[] = ["google", "microsoft", "imanage", "netdocuments"];
  const shown = providers.filter((p) => data.available.includes(p) || data.connections.some((c) => c.provider === p));
  const off = providers.filter((p) => !shown.includes(p)).map((p) => LABEL[p]);
  return (
    <div data-testid="connections">
      {notice && <div className="alert success">Connected {LABEL[notice as Provider] ?? notice}.</div>}
      {problem && <div className="alert error">{problem}</div>}
      {msg && <div className="alert info">{msg}</div>}
      <div className="conn-list">
        {shown.map((p) => {
          const c = data.connections.find((x) => x.provider === p);
          const ready = data.available.includes(p);
          return (
            <div className="conn" key={p} data-testid={`conn-${p}`}>
              <div className="conn-main">
                <div className="conn-name">{LABEL[p]}</div>
                {c ? (
                  <div className="muted small">
                    {c.account_email} · {c.files} {c.files === 1 ? "file" : "files"} linked
                    {c.last_sync_at && <> · checked {formatDate(c.last_sync_at)}</>}
                  </div>
                ) : (
                  <div className="muted small">{DETAIL[p]}</div>
                )}
                {c?.status === "error" && <div className="small" style={{ color: "var(--red)" }}>{c.last_error}</div>}
                {c?.status === "active" && c.last_error && <div className="small muted">Last check: {c.last_error}</div>}
              </div>
              <div className="row" style={{ flexWrap: "nowrap" }}>
                {c?.status === "active" && (
                  <button className="btn secondary" onClick={() => syncNow(c)}>
                    <RefreshCw size={14} /> Sync now
                  </button>
                )}
                {c?.status === "error" && (
                  <a className="btn" href={`/api/connectors/${p}/start`}>
                    Reconnect
                  </a>
                )}
                {c && (
                  <button className="btn secondary" onClick={() => remove(c)}>
                    Disconnect
                  </button>
                )}
                {!c && ready && (
                  <a className="btn" href={`/api/connectors/${p}/start`}>
                    Connect
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {off.length > 0 && <p className="muted small conn-off">Not set up on this server yet: {off.join(", ")}. See docs/CONNECTORS.md.</p>}
      <p className="muted small" style={{ marginBottom: 0 }}>
        Each person connects their own account. Whitlock reads only the files you import, and checks them every hour for new versions.
      </p>
    </div>
  );
}

// --- Google Picker, loaded from Google only when someone opens it. ---

type PickerDoc = { id: string };
type PickerData = { action: string; docs?: PickerDoc[] };
type PickerBuilder = {
  addView: (v: unknown) => PickerBuilder;
  setOAuthToken: (t: string) => PickerBuilder;
  setDeveloperKey: (k: string) => PickerBuilder;
  setAppId: (id: string) => PickerBuilder;
  setOrigin: (o: string) => PickerBuilder;
  enableFeature: (f: unknown) => PickerBuilder;
  setCallback: (cb: (d: PickerData) => void) => PickerBuilder;
  build: () => { setVisible: (v: boolean) => void };
};
type PickerApi = {
  PickerBuilder: new () => PickerBuilder;
  DocsView: new () => { setIncludeFolders: (v: boolean) => unknown };
  Feature: { MULTISELECT_ENABLED: unknown; SUPPORT_DRIVES: unknown };
  Action: { PICKED: string };
};
type GoogleWindow = Window & { gapi?: { load: (name: string, cb: () => void) => void }; google?: { picker?: PickerApi } };

function loadPicker(): Promise<PickerApi> {
  const w = window as GoogleWindow;
  if (w.google?.picker) return Promise.resolve(w.google.picker);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://apis.google.com/js/api.js";
    s.onerror = () => reject(new Error("Could not load the Google file picker."));
    s.onload = () =>
      w.gapi?.load("picker", () => (w.google?.picker ? resolve(w.google.picker) : reject(new Error("Could not load the Google file picker."))));
    document.head.appendChild(s);
  });
}

function buildPicker(picker: PickerApi, auth: { token: string; apiKey: string; appId: string }): Promise<string[]> {
  return new Promise((resolve) => {
    const view = new picker.DocsView();
    view.setIncludeFolders(true);
    new picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(auth.token)
      .setDeveloperKey(auth.apiKey)
      .setAppId(auth.appId)
      .setOrigin(window.location.origin)
      .enableFeature(picker.Feature.MULTISELECT_ENABLED)
      .enableFeature(picker.Feature.SUPPORT_DRIVES)
      .setCallback((d) => {
        if (d.action === picker.Action.PICKED) resolve((d.docs ?? []).map((x) => x.id));
        if (d.action === "cancel") resolve([]);
      })
      .build()
      .setVisible(true);
  });
}

/** "Import" on a Vault page: bring in files from a connected Google Drive or Microsoft 365 account. */
export function ImportFiles({ vaultId, folderId }: { vaultId: string; folderId: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn secondary" onClick={() => setOpen(true)} data-testid="import-open">
        <CloudDownload size={15} /> Import from an app
      </button>
      {open && (
        <ImportModal
          vaultId={vaultId}
          folderId={folderId}
          onClose={() => setOpen(false)}
          onDone={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      )}
    </>
  );
}

function ImportModal({ vaultId, folderId, onClose, onDone }: { vaultId: string; folderId: string | null; onClose: () => void; onDone: () => void }) {
  const { data, error } = useConnections();
  const apps = useFileApps();
  const [connId, setConnId] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const active = (data?.connections ?? []).filter((c) => c.status === "active");
  const appConn = apps.find((a) => `app:${a.id}` === connId) ?? (active.length ? undefined : apps[0]);
  const conn = appConn ? undefined : (active.find((c) => c.id === connId) ?? active[0]);

  async function run(ids: string[]) {
    if ((!conn && !appConn) || !ids.length) return;
    setBusy(true);
    setProblem("");
    try {
      const r = appConn
        ? await api<{ results: Result[] }>(`/api/vaults/${vaultId}/import-app`, { body: { connectionId: appConn.id, ids, folderId } })
        : await api<{ results: Result[] }>(`/api/vaults/${vaultId}/import`, { body: { connectionId: conn?.id, items: ids, folderId } });
      if (r.results.every((x) => x.ok)) return onDone();
      setResults(r.results);
    } catch (err) {
      setProblem((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    if (!conn) return;
    setProblem("");
    try {
      await run(await buildPicker(await loadPicker(), await api<{ token: string; apiKey: string; appId: string }>(`/api/connections/${conn.id}/token`)));
    } catch (err) {
      setProblem((err as Error).message);
    }
  }

  return (
    <Panel wide title="Import files" onClose={results ? onDone : onClose}>
      <div data-testid="import-modal">
        {(error || problem) && <div className="alert error">{error || problem}</div>}
        {!data && !error && <p className="muted">Loading...</p>}
        {data && !active.length && !apps.length && (
          <p>
            Connect Google Drive, Microsoft 365, iManage, NetDocuments or another file app in{" "}
            <a href="/settings#connections" className="link">
              Settings
            </a>{" "}
            first.
          </p>
        )}
        {results && (
          <div data-testid="import-results">
            {results.map((r) => (
              <div key={r.id} className="small" style={{ color: r.ok ? undefined : "var(--red)" }}>
                {r.filename}: {r.ok ? "imported" : r.error}
              </div>
            ))}
            <div className="form-actions">
              <button className="btn" onClick={onDone}>
                Done
              </button>
            </div>
          </div>
        )}
        {!results && appConn && (
          <>
            {active.length + apps.length > 1 && <AccountPick active={active} apps={apps} value={`app:${appConn.id}`} onChange={setConnId} />}
            <Browser key={appConn.id} base={`/api/apps/${appConn.id}/browse`} label={appConn.label} busy={busy} onImport={run} onCancel={onClose} />
          </>
        )}
        {!results && conn && (
          <>
            {active.length + apps.length > 1 && <AccountPick active={active} apps={apps} value={conn.id} onChange={setConnId} />}
            {conn.provider === "google" ? (
              <div>
                <p className="muted small">Pick files in Google Drive. Whitlock can read only the files you pick.</p>
                <div className="form-actions">
                  <button type="button" className="btn secondary" onClick={onClose}>
                    Cancel
                  </button>
                  <button className="btn" onClick={google} disabled={busy} data-testid="google-pick">
                    {busy ? "Importing..." : "Choose files in Google Drive"}
                  </button>
                </div>
              </div>
            ) : (
              <Browser key={conn.id} base={`/api/connections/${conn.id}/browse`} label={BROWSE_LABEL[conn.provider]} busy={busy} onImport={run} onCancel={onClose} />
            )}
          </>
        )}
      </div>
    </Panel>
  );
}

type FileApp = { id: string; app: string; label: string };

/** The person's file app connections made through Nango (Box, Dropbox, OneDrive personal). */
function useFileApps(): FileApp[] {
  const [apps, setApps] = useState<FileApp[]>([]);
  useEffect(() => {
    const load = async () => {
      try {
        const r = await api<{ connections: { id: string; app: string; status: string }[] }>("/api/apps");
        setApps(r.connections.filter((c) => c.status === "active" && FILE_APPS[c.app]).map((c) => ({ id: c.id, app: c.app, label: FILE_APPS[c.app] })));
      } catch {
        setApps([]);
      }
    };
    load();
  }, []);
  return apps;
}

const FILE_APPS: Record<string, string> = { box: "Box", dropbox: "Dropbox", "one-drive-personal": "OneDrive (personal)" };

function AccountPick({ active, apps, value, onChange }: { active: Connection[]; apps: FileApp[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="field">
      <label htmlFor="imp-acct">Account</label>
      <Select
        id="imp-acct"
        value={value}
        onChange={onChange}
        data-testid="import-account"
        options={[...active.map((c) => ({ value: c.id, label: `${LABEL[c.provider]} · ${c.account_email}` })), ...apps.map((a) => ({ value: `app:${a.id}`, label: a.label }))]}
      />
    </div>
  );
}

function Browser({ base, label, busy, onImport, onCancel }: { base: string; label: string; busy: boolean; onImport: (ids: string[]) => void; onCancel: () => void }) {
  const [trail, setTrail] = useState<{ id: string; name: string }[]>([{ id: "", name: "My files" }]);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<Item[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const folder = trail[trail.length - 1].id;

  useEffect(() => {
    const params = new URLSearchParams({ folder, q: search });
    setItems(null);
    setError("");
    const load = async () => {
      try {
        const r = await api<{ items: Item[]; more: boolean }>(`${base}?${params}`);
        setItems(r.items);
        setMore(r.more);
      } catch (err) {
        setError((err as Error).message);
      }
    };
    load();
  }, [base, folder, search]);

  function toggle(id: string) {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  }

  return (
    <div data-testid="browser">
      <form
        className="browse-search"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q.trim());
        }}
      >
        <Search size={14} />
        <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${label}`} aria-label={`Search ${label}`} />
      </form>
      <div className="crumbs small">
        {search ? (
          <button className="link" onClick={() => { setSearch(""); setQ(""); }}>
            Clear search
          </button>
        ) : (
          trail.map((t, i) => (
            <span key={`${t.id}-${i}`}>
              {i > 0 && <ChevronRight size={12} />}
              <button className="link" onClick={() => setTrail(trail.slice(0, i + 1))} disabled={i === trail.length - 1}>
                {t.name}
              </button>
            </span>
          ))
        )}
      </div>
      <div className="browse-list">
        {error && <div className="alert error">{error}</div>}
        {!items && !error && <p className="muted small">Loading...</p>}
        {items?.length === 0 && <p className="muted small">Nothing here.</p>}
        {items && more && <div className="alert warn small">There are more files than Whitlock can list here. Search by name to find one that is missing.</div>}
        {items?.map((it) =>
          it.folder ? (
            <button key={it.id} className="browse-row" onClick={() => { setSearch(""); setTrail([...trail, { id: it.id, name: it.name }]); }}>
              <Folder size={15} /> <span className="grow">{it.name}</span>
              <ChevronRight size={14} />
            </button>
          ) : (
            <label key={it.id} className={`browse-row${it.importable ? "" : " off"}`} title={it.importable ? "" : "Only PDF, DOCX, XLSX, PPTX, TXT and MD files can be imported."}>
              <input type="checkbox" checked={picked.has(it.id)} disabled={!it.importable} onChange={() => toggle(it.id)} />
              <FileText size={15} /> <span className="grow">{it.name}</span>
              <span className="muted small">{size(it.size)}</span>
            </label>
          ),
        )}
      </div>
      <div className="form-actions">
        <button type="button" className="btn secondary" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn" disabled={busy || !picked.size} onClick={() => onImport([...picked])} data-testid="import-go">
          {busy ? "Importing..." : `Import ${picked.size || ""} ${picked.size === 1 ? "file" : "files"}`.replace("  ", " ")}
        </button>
      </div>
    </div>
  );
}
