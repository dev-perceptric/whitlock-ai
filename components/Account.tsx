"use client";

import { useCallback, useEffect, useState } from "react";
import { FileType2, Monitor } from "lucide-react";
import { api, formatDate } from "@/lib/client";

type Status = { enabled: boolean; backupLeft: number; available: boolean };
type Session = { id: string; kind: "web" | "word"; device: string; ip: string; created_at: string; last_seen_at: string | null; current: boolean };

function BackupCodes({ codes }: { codes: string[] }) {
  return (
    <div className="alert warn" data-testid="backup-codes">
      <b>Save these backup codes now.</b> Each one works once if you lose your phone. They will not be shown again.
      <div className="codes">
        {codes.map((c) => (
          <code key={c}>{c}</code>
        ))}
      </div>
    </div>
  );
}

/** Turn two-step sign-in on or off. `required` is the firm-required setup screen. */
export function TwoStepCard({ required = false }: { required?: boolean }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setStatus(await api<Status>("/api/account/two-step"));
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function act(fn: () => Promise<void>) {
    setError("");
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const start = () => act(async () => setSetup(await api<{ secret: string; qr: string }>("/api/account/two-step/start", { body: {} })));
  const confirm = () =>
    act(async () => {
      const r = await api<{ backupCodes: string[] }>("/api/account/two-step/confirm", { body: { code } });
      setCodes(r.backupCodes);
      setSetup(null);
      setCode("");
      await load();
    });
  const pass = () =>
    act(async () => {
      await api("/api/account/two-step/verify", { body: { code } });
      window.location.href = "/chat";
    });
  const disable = () =>
    act(async () => {
      await api("/api/account/two-step", { method: "DELETE", body: { code } });
      setCode("");
      await load();
    });
  const renew = () =>
    act(async () => {
      setCodes((await api<{ backupCodes: string[] }>("/api/account/two-step/backup-codes", { body: { code } })).backupCodes);
      setCode("");
      await load();
    });

  if (!status) return <p className="muted">{error || "Loading..."}</p>;
  return (
    <div data-testid="two-step">
      {error && <div className="alert error">{error}</div>}
      {codes.length > 0 && <BackupCodes codes={codes} />}
      {required && codes.length > 0 && (
        <a className="btn" href="/chat">
          Continue to Whitlock
        </a>
      )}
      {!status.available && <div className="alert warn">Two-step sign-in needs CONNECTOR_KEY on the server.</div>}
      {status.enabled && required && codes.length === 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void pass();
          }}
        >
          <p>Two-step sign-in is already on for your account. Enter a code from your authenticator app, or a backup code, to continue on this device.</p>
          <div className="row">
            <input type="text" inputMode="text" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Current code" aria-label="Current code" className="code-input" maxLength={20} />
            <button className="btn" type="submit" disabled={!code}>
              Continue
            </button>
          </div>
        </form>
      )}
      {status.enabled && !required && (
        <>
          <p>
            <span className="pill green">On</span> Sign-in asks for a code from your authenticator app. {status.backupLeft} backup codes left.
          </p>
          <div className="row">
            <input type="text" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Current code" aria-label="Current code" className="code-input" />
            <button className="btn secondary" onClick={renew} disabled={!code}>
              New backup codes
            </button>
            <button className="btn secondary" onClick={disable} disabled={!code}>
              Turn off
            </button>
          </div>
        </>
      )}
      {!status.enabled && !setup && status.available && (
        <>
          <p>{required ? "Your firm requires two-step sign-in. Set it up to continue." : "Add a second step to sign-in: a 6-digit code from an app like Microsoft Authenticator, Google Authenticator or 1Password."}</p>
          <button className="btn" onClick={start} data-testid="two-step-start">
            Set up two-step sign-in
          </button>
        </>
      )}
      {setup && (
        <div className="two-step-setup">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={setup.qr} alt="QR code for your authenticator app" width={180} height={180} />
          <div>
            <p className="small">Scan the code with your authenticator app, or type this key:</p>
            <code className="secret" data-testid="two-step-secret">
              {setup.secret}
            </code>
            <div className="row space-top">
              <input type="text" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit code" aria-label="6-digit code" className="code-input" />
              <button className="btn" onClick={confirm} disabled={!code}>
                Turn on
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Where you are signed in, with sign-out buttons. */
export function SessionsCard() {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setSessions((await api<{ sessions: Session[] }>("/api/account/sessions")).sessions);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function end(query: string) {
    try {
      await api(`/api/account/sessions?${query}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!sessions) return <p className="muted">{error || "Loading..."}</p>;
  return (
    <div data-testid="sessions">
      {error && <div className="alert error">{error}</div>}
      <table className="dtable">
        <thead>
          <tr>
            <th>Device</th>
            <th>IP address</th>
            <th>Last used</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {sessions.map((s) => (
            <tr key={s.id}>
              <td>
                <span className="name">
                  {s.kind === "word" ? <FileType2 size={16} aria-hidden /> : <Monitor size={16} aria-hidden />} {s.device} {s.current && <span className="pill green">This device</span>}
                </span>
              </td>
              <td className="dim">{s.ip}</td>
              <td className="dim">{s.last_seen_at ? formatDate(s.last_seen_at) : formatDate(s.created_at)}</td>
              <td className="num">
                {!s.current && (
                  <button className="btn ghost sm" onClick={() => end(`id=${encodeURIComponent(s.id)}`)}>
                    Sign out
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {sessions.length > 1 && (
        <button className="btn secondary space-top" onClick={() => end("all=1")} data-testid="sign-out-others">
          Sign out everywhere else
        </button>
      )}
    </div>
  );
}

export function PasswordCard() {
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setMsg("");
    setError("");
    try {
      await api("/api/account/password", { body: Object.fromEntries(new FormData(form).entries()) });
      form.reset();
      setMsg("Password changed. Your other sign-ins have ended.");
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <form onSubmit={onSubmit} className="grid-2">
      {msg && <div className="alert success">{msg}</div>}
      {error && <div className="alert error">{error}</div>}
      <div className="field">
        <label htmlFor="pw-current">Current password</label>
        <input id="pw-current" name="current" type="password" required autoComplete="current-password" />
      </div>
      <div className="field">
        <label htmlFor="pw-new">New password</label>
        <input id="pw-new" name="password" type="password" required minLength={8} autoComplete="new-password" />
      </div>
      <div>
        <button className="btn" type="submit">
          Change password
        </button>
      </div>
    </form>
  );
}
