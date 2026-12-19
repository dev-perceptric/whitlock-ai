"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client";

export function AuthForm({ mode, next = "/chat" }: { mode: "login" | "signup"; next?: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(e.currentTarget);
    try {
      await api(`/api/auth/${mode}`, {
        body: Object.fromEntries(form.entries()),
      });
      window.location.href = next;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <div className="auth-art">
        <div className="brand">Whitlock</div>
        <div className="big">
          Your firm&apos;s documents, answered with the page and the quote.
        </div>
        <div className="foot">Threads · Vaults · Review tables · Workflows</div>
      </div>
      <div className="auth-form">
        <div className="auth-box">
          <h1>{mode === "login" ? "Sign in" : "Create a workspace"}</h1>
          <p className="auth-sub">
            {mode === "login"
              ? "Sign in to your firm's workspace."
              : "Set up Whitlock for your firm."}
          </p>
          <form onSubmit={onSubmit}>
            {error && <div className="alert error">{error}</div>}
            {mode === "signup" && (
              <>
                <div className="field">
                  <label htmlFor="firm">Firm name</label>
                  <input
                    id="firm"
                    name="firm"
                    type="text"
                    required
                    maxLength={120}
                    autoComplete="organization"
                  />
                </div>
                <div className="field">
                  <label htmlFor="name">Your name</label>
                  <input
                    id="name"
                    name="name"
                    type="text"
                    required
                    maxLength={120}
                    autoComplete="name"
                  />
                </div>
              </>
            )}
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
              />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={mode === "signup" ? 8 : undefined}
                autoComplete={
                  mode === "signup" ? "new-password" : "current-password"
                }
              />
              {mode === "signup" && (
                <div className="hint">At least 8 characters.</div>
              )}
            </div>
            <button className="btn" type="submit" disabled={busy}>
              {busy
                ? "Please wait..."
                : mode === "login"
                  ? "Sign in"
                  : "Create workspace"}
            </button>
          </form>
          <p className="muted small" style={{ marginTop: 18 }}>
            {mode === "login" ? (
              <>
                New firm? <Link href="/signup">Create a workspace</Link>
              </>
            ) : (
              <>
                Already have an account? <Link href="/login">Sign in</Link>
              </>
            )}
          </p>
        </div>
      </div>
    </main>
  );
}
