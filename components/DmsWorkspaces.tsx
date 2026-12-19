"use client";

import { useEffect, useState } from "react";
import { ChevronRight, FolderOpen, RefreshCw, Search, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { useAction } from "./Matters";

type Provider = "imanage" | "netdocuments";
export type DmsLinkItem = {
  id: string;
  provider: Provider;
  workspace_name: string;
  vault_id: string;
  vault_name: string;
  last_checked_at: string | null;
  last_error: string | null;
  files: number;
};
export type DmsAccount = { id: string; provider: Provider; account_email: string; status: string };
type Item = { id: string; name: string; folder: boolean };

const LABEL: Record<Provider, string> = { imanage: "iManage", netdocuments: "NetDocuments" };
const WHEN: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" };

/** A workspace can be linked; cabinets are opened to find one. */
const linkable = (id: string) => id.startsWith("ws:") || id.startsWith("f:");

/** iManage and NetDocuments workspaces linked to this matter. New files there come into the Vault every hour. */
export function DmsWorkspaces({
  matterId,
  links,
  accounts,
  vaults,
  canLink,
  defaultSearch,
}: {
  matterId: string;
  links: DmsLinkItem[];
  accounts: DmsAccount[];
  vaults: { id: string; name: string }[];
  canLink: boolean;
  defaultSearch: string;
}) {
  const { busy, error, run } = useAction();
  const [msg, setMsg] = useState("");
  const ready = accounts.filter((a) => a.status === "active");
  const check = (id: string) =>
    run(async () => {
      const r = await api<{ imported: number }>(`/api/dms-links/${id}/check`, { body: {} });
      setMsg(r.imported === 1 ? "1 new file imported." : `${r.imported} new files imported.`);
    });
  const remove = (l: DmsLinkItem) => {
    if (!window.confirm(`Unlink ${l.workspace_name}? Files already imported stay in ${l.vault_name}.`)) return;
    void run(async () => void (await api(`/api/dms-links/${l.id}`, { method: "DELETE" })));
  };
  return (
    <div className="card" id="workspaces" data-testid="dms">
      <div className="card-head">
        <h2>Document management</h2>
      </div>
      <p className="small muted">
        Link this matter&apos;s iManage or NetDocuments workspace. New files there come into a Vault every hour, and new versions show up as new versions. The matter&apos;s ethical walls apply.
      </p>
      {error && <div className="alert error">{error}</div>}
      {msg && <div className="alert info">{msg}</div>}
      {links.map((l) => (
        <div key={l.id} className="docket" data-testid="dms-link">
          <div className="row">
            <FolderOpen size={15} />
            <b>{l.workspace_name}</b>
            <span className="muted small">
              {LABEL[l.provider]} · into {l.vault_name} · {l.files} {l.files === 1 ? "file" : "files"}
            </span>
            <span className="spacer" />
            <button type="button" className="btn ghost sm" disabled={busy} onClick={() => void check(l.id)} data-testid="dms-check">
              <RefreshCw size={14} /> Check now
            </button>
            <button type="button" className="btn ghost sm" disabled={busy} onClick={() => remove(l)} aria-label="Unlink workspace">
              <Trash2 size={14} />
            </button>
          </div>
          <div className="small muted">
            {l.last_checked_at ? `Checked ${new Date(l.last_checked_at).toLocaleString("en-US", WHEN)}` : "Not checked yet"}
            {l.last_error && <span className="error-text"> · {l.last_error}</span>}
          </div>
        </div>
      ))}
      {canLink && !vaults.length && <p className="small muted">Make a Vault under this matter first, to hold the files.</p>}
      {canLink && vaults.length > 0 && !ready.length && (
        <p className="small muted">
          Connect iManage or NetDocuments in{" "}
          <a className="link" href="/settings#connections">
            Settings
          </a>{" "}
          to link a workspace.
        </p>
      )}
      {canLink && vaults.length > 0 && ready.length > 0 && (
        <LinkForm matterId={matterId} accounts={ready} vaults={vaults} defaultSearch={links.length ? "" : defaultSearch} linked={links.map((l) => l.workspace_name)} />
      )}
    </div>
  );
}

function LinkForm({
  matterId,
  accounts,
  vaults,
  defaultSearch,
  linked,
}: {
  matterId: string;
  accounts: DmsAccount[];
  vaults: { id: string; name: string }[];
  defaultSearch: string;
  linked: string[];
}) {
  const [connId, setConnId] = useState(accounts[0].id);
  const [vaultId, setVaultId] = useState(vaults[0].id);
  const [trail, setTrail] = useState<Item[]>([]);
  const [q, setQ] = useState(defaultSearch);
  const [search, setSearch] = useState(defaultSearch);
  const [items, setItems] = useState<Item[] | null>(null);
  const [problem, setProblem] = useState("");
  const { busy, error, run } = useAction();
  const folder = trail.length ? trail[trail.length - 1].id : "";

  useEffect(() => {
    const params = new URLSearchParams({ folder, q: search });
    setItems(null);
    setProblem("");
    const load = async () => {
      try {
        setItems((await api<{ items: Item[] }>(`/api/connections/${connId}/browse?${params}`)).items.filter((i) => i.folder));
      } catch (err) {
        setProblem((err as Error).message);
      }
    };
    load();
  }, [connId, folder, search]);

  const link = (it: Item) => run(async () => void (await api(`/api/matters/${matterId}/dms`, { body: { connectionId: connId, workspaceId: it.id, workspaceName: it.name, vaultId } })));

  return (
    <div className="dms-form" data-testid="dms-form">
      <div className="row">
        {accounts.length > 1 && (
          <select className="docket-vault" value={connId} onChange={(e) => { setConnId(e.target.value); setTrail([]); }} aria-label="Account">
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {LABEL[a.provider]} · {a.account_email}
              </option>
            ))}
          </select>
        )}
        <select className="docket-vault" value={vaultId} onChange={(e) => setVaultId(e.target.value)} aria-label="Vault for files">
          {vaults.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
      </div>
      <form
        className="browse-search"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q.trim());
        }}
      >
        <Search size={14} />
        <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search workspaces by name or matter number" aria-label="Search workspaces" />
      </form>
      {trail.length > 0 && (
        <div className="crumbs small">
          <button type="button" className="link" onClick={() => setTrail([])}>
            Top
          </button>
          {trail.map((t, i) => (
            <span key={t.id}>
              <ChevronRight size={12} />
              <button type="button" className="link" onClick={() => setTrail(trail.slice(0, i + 1))}>
                {t.name}
              </button>
            </span>
          ))}
        </div>
      )}
      {(problem || error) && <div className="alert error">{problem || error}</div>}
      <div className="browse-list">
        {!items && !problem && <p className="muted small">Loading...</p>}
        {items?.length === 0 && <p className="muted small">No workspaces found.</p>}
        {items?.map((it) => (
          <div key={it.id} className="browse-row" data-testid="dms-workspace">
            <FolderOpen size={15} />
            <span className="grow">{it.name}</span>
            {linked.includes(it.name) && <span className="muted small">Linked</span>}
            {linkable(it.id) && !linked.includes(it.name) && (
              <button type="button" className="btn sm" disabled={busy} onClick={() => void link(it)} data-testid="dms-link-btn">
                Link
              </button>
            )}
            <button type="button" className="btn ghost sm" onClick={() => { setSearch(""); setTrail([...trail, it]); }} aria-label={`Open ${it.name}`}>
              <ChevronRight size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
