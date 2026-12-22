"use client";

import { useEffect } from "react";

/** Shown when a page breaks. The reference matches the server log, so support can find the cause. */
export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error && typeof error === "object" && "digest" in error ? String(error.digest) : "";
  return (
    <main className="error-screen" role="alert">
      <div>
        <h1 className="title">This page did not load</h1>
        <p className="muted">Something went wrong on our side. Trying again usually fixes it.</p>
        <button className="btn" onClick={() => retry()}>
          Try again
        </button>
        {digest && <p className="muted small">If it keeps happening, send your admin this reference: {digest}</p>}
      </div>
    </main>
  );
}
