"use client";

import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/components/Logo";
import { api } from "@/lib/client";

const MIN_PASSWORD = 8;
const NAME_MAX = 120;

/** The two-column frame shared by sign-in, sign-up, reset and join pages. */
export function AuthShell({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <main className="auth">
      <div className="auth-art">
        <div className="brand"><Logo /></div>
        <div className="big">Your firm&apos;s documents, answered with the page and the quote.</div>
        <div className="foot">Threads · Vaults · Review tables · Workflows</div>
      </div>
      <div className="auth-form">
        <div className="auth-box">
          <div className="auth-logo"><Logo /></div>
          <h1>{title}</h1>
          <p className="auth-sub">{sub}</p>
          {children}
        </div>
      </div>
    </main>
  );
}

/** Ends this sign-in and opens another page, for pages without the sidebar. */
export function SignOutButton({ next, children }: { next: string; children: React.ReactNode }) {
  const [error, setError] = useState("");
  async function onClick() {
    try {
      await api("/api/auth/logout", { body: {} });
      window.location.href = next;
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <>
      <button className="link" type="button" onClick={onClick}>
        {children}
      </button>
      {error && <span className="alert error">{error}</span>}
    </>
  );
}

/** Shown above the button that creates an account, so people accept the terms before they use Whitlock. */
export function Agree({ by, firm = false }: { by: string; firm?: boolean }) {
  return (
    <p className="hint agree" data-testid="agree">
      By {by}, you agree to the <a href="/terms" target="_blank">Terms of service</a> and <a href="/privacy" target="_blank">Privacy policy</a>
      {firm ? ", and confirm that you may accept them for your firm" : ""}.
    </p>
  );
}

const SUBMIT: Record<"login" | "signup", string> = { login: "Sign in", signup: "Create workspace" };

export function AuthForm({
  mode,
  next = "/chat",
  sso = [],
  problem = "",
}: {
  mode: "login" | "signup";
  next?: string;
  sso?: { id: string; label: string }[];
  problem?: string;
}) {
  const [error, setError] = useState(problem);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<"password" | "code">("password");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(e.currentTarget);
    try {
      const url = step === "code" ? "/api/auth/verify-code" : `/api/auth/${mode}`;
      const r = await api<{ needCode?: boolean }>(url, { body: Object.fromEntries(form.entries()) });
      if (r.needCode) {
        setStep("code");
        setBusy(false);
        return;
      }
      window.location.href = next;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (step === "code") {
    return (
      <AuthShell title="Two-step sign-in" sub="Enter the 6-digit code from your authenticator app, or one of your backup codes.">
        <form onSubmit={onSubmit}>
          {error && <div className="alert error">{error}</div>}
          <div className="field">
            <label htmlFor="code">Code</label>
            <input id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" required autoFocus maxLength={20} />
          </div>
          <button className="btn" type="submit" disabled={busy}>
            {busy ? "Checking..." : "Sign in"}
          </button>
        </form>
        <p className="muted small auth-foot">
          <button
            className="link"
            onClick={() => {
              setStep("password");
              setError("");
            }}
          >
            Start over
          </button>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={mode === "login" ? "Sign in" : "Create a workspace"} sub={mode === "login" ? "Sign in to your firm's workspace." : "Set up Whitlock for your firm."}>
      {mode === "login" && (
        <div className="sso-buttons">
          {sso.map((s) => (
            <a key={s.id} className="btn secondary sso-btn" href={`/api/sso/${s.id}/start?next=${encodeURIComponent(next)}`}>
              {s.label}
            </a>
          ))}
          <a className="btn secondary sso-btn" href={`/sso?next=${encodeURIComponent(next)}`}>
            Sign in with your firm&apos;s SSO
          </a>
          <div className="or">or</div>
        </div>
      )}
      <form onSubmit={onSubmit}>
        {error && <div className="alert error">{error}</div>}
        {mode === "signup" && (
          <>
            <div className="field">
              <label htmlFor="firm">Firm name</label>
              <input id="firm" name="firm" type="text" required maxLength={NAME_MAX} autoComplete="organization" />
            </div>
            <div className="field">
              <label htmlFor="name">Your name</label>
              <input id="name" name="name" type="text" required maxLength={NAME_MAX} autoComplete="name" />
            </div>
          </>
        )}
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={mode === "signup" ? MIN_PASSWORD : undefined}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
          />
          {mode === "signup" && <div className="hint">At least {MIN_PASSWORD} characters.</div>}
        </div>
        {mode === "signup" && <Agree by="creating a workspace" firm />}
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Please wait..." : SUBMIT[mode]}
        </button>
      </form>
      <p className="muted small auth-foot">
        {mode === "login" ? (
          <>
            <Link href="/forgot">Forgot password?</Link> · New firm? <Link href="/signup">Create a workspace</Link>
          </>
        ) : (
          <>
            Already have an account? <Link href="/login">Sign in</Link>
          </>
        )}
      </p>
    </AuthShell>
  );
}

/** Ask for a reset link. */
export function ForgotForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    try {
      await api("/api/auth/forgot", { body: Object.fromEntries(new FormData(e.currentTarget).entries()) });
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <AuthShell title="Reset your password" sub="Enter your email and we'll send you a link.">
      {sent ? (
        <div className="alert success" data-testid="forgot-sent">
          If an account uses that email, a reset link is on its way. It works for 1 hour.
        </div>
      ) : (
        <form onSubmit={onSubmit}>
          {error && <div className="alert error">{error}</div>}
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" required autoComplete="email" />
          </div>
          <button className="btn" type="submit">
            Send link
          </button>
        </form>
      )}
      <p className="muted small auth-foot">
        <Link href="/login">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}

/** Set a new password from a reset link. */
export function ResetForm({ token }: { token: string }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    try {
      await api("/api/auth/reset", { body: { token, password: new FormData(e.currentTarget).get("password") } });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <AuthShell title="Set a new password" sub="All your other sign-ins will end.">
      {done ? (
        <div className="alert success" data-testid="reset-done">
          Password changed. <Link href="/login">Sign in</Link>
        </div>
      ) : (
        <form onSubmit={onSubmit}>
          {error && <div className="alert error">{error}</div>}
          <div className="field">
            <label htmlFor="password">New password</label>
            <input id="password" name="password" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" />
            <div className="hint">At least {MIN_PASSWORD} characters.</div>
          </div>
          <button className="btn" type="submit">
            Set password
          </button>
        </form>
      )}
    </AuthShell>
  );
}

/** Join a firm from an invite link. */
export function JoinForm({
  token,
  firm,
  email,
  name,
  hasAccount,
  signedInAs,
}: {
  token: string;
  firm: string;
  email: string;
  name: string;
  hasAccount: boolean;
  signedInAs: string | null;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function join(body: Record<string, unknown>) {
    setError("");
    setBusy(true);
    try {
      await api("/api/join", { body: { token, ...body } });
      window.location.href = "/chat";
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  const signIn = `/login?next=${encodeURIComponent(`/join/${token}`)}`;
  const wrongAccount = signedInAs !== null && signedInAs !== email;
  return (
    <AuthShell title={`Join ${firm}`} sub={`You were invited as ${email}.`}>
      {error && <div className="alert error">{error}</div>}
      {hasAccount && signedInAs === email && (
        <>
          <Agree by="joining" />
          <button className="btn" disabled={busy} onClick={() => join({})} data-testid="join-accept">
            Join {firm}
          </button>
        </>
      )}
      {hasAccount && signedInAs !== email && (
        <p>
          {wrongAccount && <>You&apos;re signed in as {signedInAs}. </>}
          {wrongAccount ? <SignOutButton next={signIn}>Sign in as {email}</SignOutButton> : <Link href={signIn}>Sign in as {email}</Link>} to accept.
        </p>
      )}
      {!hasAccount && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            join(Object.fromEntries(new FormData(e.currentTarget).entries()));
          }}
        >
          {wrongAccount && <p className="hint">You&apos;re signed in as {signedInAs}. Joining as {email} signs that account out in this browser.</p>}
          <div className="field">
            <label htmlFor="name">Your name</label>
            <input id="name" name="name" type="text" required maxLength={NAME_MAX} defaultValue={name} autoComplete="name" />
          </div>
          <div className="field">
            <label htmlFor="password">Choose a password</label>
            <input id="password" name="password" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" />
            <div className="hint">At least {MIN_PASSWORD} characters.</div>
          </div>
          <Agree by="joining" />
          <button className="btn" type="submit" disabled={busy}>
            {busy ? "Joining..." : `Join ${firm}`}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

/** Find the firm's SAML sign-in from a work email. */
export function SsoForm({ next, problem }: { next: string; problem: string }) {
  const [error, setError] = useState(problem);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await api<{ url: string }>("/api/sso/find", { body: { email: new FormData(e.currentTarget).get("email"), next } });
      window.location.href = r.url;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <AuthShell title="Single sign-on" sub="Enter your work email and we'll send you to your firm's sign-in.">
      <form onSubmit={onSubmit}>
        {error && <div className="alert error">{error}</div>}
        <div className="field">
          <label htmlFor="email">Work email</label>
          <input id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Please wait..." : "Continue"}
        </button>
      </form>
      <p className="muted small auth-foot">
        <Link href={`/login?next=${encodeURIComponent(next)}`}>Back to sign in</Link>
      </p>
    </AuthShell>
  );
}
