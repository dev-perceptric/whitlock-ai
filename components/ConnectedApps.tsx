"use client";

import { useEffect, useRef, useState } from "react";
import { Plug, RefreshCw, Trash2 } from "lucide-react";
import { api } from "@/lib/client";

type App = { key: string; label: string; kind: "files" | "search"; about: string };
type Conn = { id: string; app: string; status: "active" | "error"; last_error: string | null; last_sync_at: string | null; files: number };
type Setup = { on: boolean; webhooks: boolean; apps: App[]; allowed: string[] };

const POLL_MS = 2000;
const POPUP = "width=520,height=720";

/** Settings: the apps the firm allows (the owner picks), and this person's own connections. */
export function ConnectedApps({ owner }: { owner: boolean }) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [conns, setConns] = useState<Conn[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = async () => {
    try {
      const s = await api<Setup>("/api/org/apps");
      setSetup(s);
      if (s.on) setConns((await api<{ connections: Conn[] }>("/api/apps")).connections);
    } catch (err) {
      setError((err as Error).message);
    }
  };
  useEffect(() => {
    load();
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, []);

  const check = async () => setConns((await api<{ connections: Conn[] }>("/api/apps/check", { body: {} })).connections);

  /** Open Nango's pop-up, then save the connection when it closes. */
  const open = async (path: string, body: Record<string, unknown>, label: string) => {
    setError("");
    setNote("");
    setBusy(label);
    try {
      const s = await api<{ link: string }>(path, { body });
      if (!s.link) throw new Error("Nango gave no sign-in link. Set NANGO_CONNECT_URL for a self-hosted Nango.");
      const win = window.open(s.link, "nango-connect", POPUP);
      if (timer.current) clearInterval(timer.current);
      timer.current = setInterval(async () => {
        if (win && !win.closed) return;
        if (timer.current) clearInterval(timer.current);
        await act(label, async () => {
          await check();
          setNote(`${label}: done. If it is not listed, try again.`);
        });
      }, POLL_MS);
    } catch (err) {
      setError((err as Error).message);
      setBusy("");
    }
  };

  const act = async (label: string, fn: () => Promise<void>) => {
    setError("");
    setBusy(label);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  };

  const toggleAllowed = (key: string) =>
    act("allowed", async () => {
      if (!setup) return;
      const next = setup.allowed.includes(key) ? setup.allowed.filter((k) => k !== key) : [...setup.allowed, key];
      const r = await api<{ allowed: string[] }>("/api/org/apps", { method: "PUT", body: { apps: next } });
      setSetup({ ...setup, allowed: r.allowed });
    });

  if (!setup) return <p className="muted small">{error || "Loading..."}</p>;
  if (!setup.on) return <p className="muted small">Connected apps are not set up on this server. Add the Nango keys (NANGO_SECRET_KEY) to turn them on.</p>;
  const byKey = new Map(conns.map((c) => [c.app, c]));
  const allowed = setup.apps.filter((a) => setup.allowed.includes(a.key));

  return (
    <div data-testid="connected-apps">
      {error && <div className="alert error">{error}</div>}
      {note && <div className="small muted">{note}</div>}
      {owner && (
        <div className="apps-allowed" data-testid="apps-allowed">
          <div className="small muted">Apps people in the firm may connect (owner only):</div>
          {setup.apps.map((a) => (
            <label key={a.key} className="check">
              <input type="checkbox" checked={setup.allowed.includes(a.key)} disabled={busy === "allowed"} onChange={() => toggleAllowed(a.key)} data-testid={`allow-${a.key}`} />
              {a.label}
            </label>
          ))}
        </div>
      )}
      {!allowed.length && <p className="muted small">Your firm has not turned on any apps yet.</p>}
      <table className="dtable">
        <tbody>
          {allowed.map((a) => {
            const c = byKey.get(a.key);
            return (
              <tr key={a.key} data-testid={`app-${a.key}`}>
                <td>
                  <div className="name">
                    <Plug size={15} /> {a.label}
                  </div>
                  <div className="small muted">{a.about}</div>
                </td>
                <td className="small">
                  {!c && <span className="muted">Not connected</span>}
                  {c?.status === "active" && <span className="pill green">Connected{a.kind === "files" ? ` · ${c.files} ${c.files === 1 ? "file" : "files"}` : ""}</span>}
                  {c?.status === "error" && <span className="pill red" title={c.last_error ?? ""}>Sign-in broke</span>}
                </td>
                <td>
                  <div className="date-actions">
                  {!c && (
                    <button className="btn secondary" disabled={!!busy} onClick={() => open("/api/apps/session", { app: a.key }, a.label)} data-testid={`connect-${a.key}`}>
                      Connect
                    </button>
                  )}
                  {c?.status === "error" && (
                    <button className="btn" disabled={!!busy} onClick={() => open(`/api/apps/${c.id}/reconnect`, {}, a.label)} data-testid={`reconnect-${a.key}`}>
                      Reconnect
                    </button>
                  )}
                  {c?.status === "active" && a.kind === "files" && (
                    <button
                      className="btn ghost"
                      disabled={!!busy}
                      onClick={() => act(a.label, async () => setNote(`${(await api<{ changed: number }>(`/api/apps/${c.id}/sync`, { body: {} })).changed} files updated.`))}
                      aria-label={`Sync ${a.label}`}
                    >
                      <RefreshCw size={14} />
                    </button>
                  )}
                  {c && (
                    <button
                      className="btn ghost"
                      disabled={!!busy}
                      onClick={() => act(a.label, async () => {
                        await api(`/api/apps/${c.id}`, { method: "DELETE" });
                        setConns(conns.filter((x) => x.id !== c.id));
                      })}
                      aria-label={`Remove ${a.label}`}
                      data-testid={`remove-${a.key}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
