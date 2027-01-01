"use client";

import { useCallback, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { Markdown } from "./Markdown";
import { call, SignedOut } from "@/lib/addin-client";
import { emailWithFiles, inOutlook, onItemChanged, openReply, readEmail, attachmentContent, type OpenEmail } from "@/lib/mailbox";
import { loadOffice, signInDialog } from "@/lib/office";
import { Select } from "./Select";

const TOKEN_KEY = "wl_outlook_token";
const SOURCE_PREVIEW = 200;
const KB = 1024;

type Home = {
  user: { name: string; email: string };
  org: { name: string };
  vaults: { id: string; name: string }[];
  playbooks: { id: string; name: string }[];
};
type Cited = { n: number; filename: string; page: number; text: string };
type Saved = { documentId: string | null; vaultId: string; files: { filename: string; ok: boolean; error?: string; documentId?: string }[] };
type Issue = { id: string; severity: "high" | "medium" | "low"; title: string; reason: string; position: string; source: string };
type Review = { reviewId: string; issuesUrl: string; issues: Issue[]; playbook: { id: string; name: string } | null };
type Tab = "save" | "ask" | "reply" | "review";
type Runner = <T>(fn: () => Promise<T>) => Promise<T | null>;

const TAB_LABEL: Record<Tab, string> = { save: "Save", ask: "Ask", reply: "Reply", review: "Review" };
const SEVERITY_PILL: Record<Issue["severity"], string> = { high: "red", medium: "amber", low: "" };

/** The task pane that opens next to an email in Outlook. */
export function OutlookPane() {
  const [ready, setReady] = useState(false);
  const [outlook, setOutlook] = useState(false);
  const [token, setToken] = useState("");
  const [home, setHome] = useState<Home | null>(null);
  const [email, setEmail] = useState<OpenEmail | null>(null);
  const [vaultId, setVaultId] = useState("");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("save");

  const signOutLocal = useCallback((message = "") => {
    window.localStorage.removeItem(TOKEN_KEY);
    setToken("");
    setHome(null);
    setError(message);
  }, []);

  const run: Runner = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<T | null> => {
      setError("");
      try {
        return await fn();
      } catch (err) {
        if (err instanceof SignedOut) signOutLocal(err.message);
        else setError((err as Error).message);
        return null;
      }
    },
    [signOutLocal],
  );

  const loadEmail = useCallback(async () => setEmail(await run(readEmail)), [run]);

  useEffect(() => {
    const start = async () => {
      await loadOffice();
      const inside = inOutlook();
      setOutlook(inside);
      setToken(window.localStorage.getItem(TOKEN_KEY) ?? "");
      setReady(true);
      if (inside) {
        onItemChanged(loadEmail);
        await loadEmail();
      }
    };
    start();
  }, [loadEmail]);

  useEffect(() => {
    if (!token) return;
    const load = async () => setHome(await run(() => call<Home>(token, "/api/word/me")));
    load();
  }, [token, run]);

  async function signIn() {
    setError("");
    try {
      const office = await loadOffice();
      if (!office) throw new Error("Open this panel inside Outlook.");
      const t = await signInDialog(office, `${window.location.origin}/word/signin`);
      if (!t) throw new Error("Sign-in failed.");
      window.localStorage.setItem(TOKEN_KEY, t);
      setToken(t);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function signOut() {
    try {
      await call(token, "/api/word/me", undefined, "DELETE");
    } catch {
      // Signed out on this side either way.
    }
    signOutLocal();
  }

  if (!ready) return <main className="wp"><p className="muted">Loading...</p></main>;
  // A new email starts each tab fresh.
  const mailKey = email ? `${email.subject}|${email.from}|${email.date}` : "";
  return (
    <main className="wp" data-testid="outlook-pane">
      <header className="wp-head">
        <span className="wp-brand"><Logo /></span>
        {home && (
          <span className="wp-who small" data-testid="outlook-who">
            {home.user.name} · {home.org.name}
            <button className="link" onClick={signOut}>
              Sign out
            </button>
          </span>
        )}
      </header>
      {!outlook && <div className="alert warn">This panel works inside Outlook. Open an email, then choose Whitlock from the ribbon or the Apps menu.</div>}
      {error && <div className="alert error">{error}</div>}
      {!token && (
        <div className="wp-signin">
          <p>Sign in with your Whitlock account to save emails to a matter, ask about them, draft replies and review attached contracts.</p>
          <button className="btn" onClick={signIn} data-testid="outlook-signin">
            Sign in
          </button>
        </div>
      )}
      {token && !home && !error && <p className="muted">Loading...</p>}
      {home && email && (
        <>
          <div className="wp-mail small" data-testid="outlook-email">
            <b>{email.subject || "(no subject)"}</b>
            <span className="muted">
              {email.from}
              {email.attachments.length > 0 && ` · ${email.attachments.length} attachment${email.attachments.length === 1 ? "" : "s"}`}
            </span>
          </div>
          <Select
            aria-label="Matter Vault"
            value={vaultId}
            onChange={setVaultId}
            data-testid="outlook-vault"
            options={[{ value: "", label: "Matter Vault: none" }, ...home.vaults.map((v) => ({ value: v.id, label: v.name }))]}
          />
          <nav className="wp-tabs" role="tablist">
            {(["save", "ask", "reply", "review"] as Tab[]).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
                {TAB_LABEL[t]}
              </button>
            ))}
          </nav>
          {tab === "save" && <SaveTab key={mailKey} email={email} vaultId={vaultId} token={token} run={run} />}
          {tab === "ask" && <AskTab key={mailKey} email={email} vaultId={vaultId} token={token} run={run} />}
          {tab === "reply" && <ReplyTab key={mailKey} email={email} vaultId={vaultId} token={token} run={run} />}
          {tab === "review" && <ReviewTab key={mailKey} email={email} home={home} token={token} run={run} />}
        </>
      )}
    </main>
  );
}

type TabProps = { email: OpenEmail; vaultId: string; token: string; run: Runner };

function SaveTab({ email, vaultId, token, run }: TabProps) {
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);

  async function save() {
    setBusy(true);
    setSaved(await run(async () => call<Saved>(token, "/api/outlook/save", { vaultId, email: await emailWithFiles(email) })));
    setBusy(false);
  }

  const ok = saved?.files.filter((f) => f.ok).length ?? 0;
  return (
    <div className="wp-form" data-testid="outlook-save">
      <p className="small muted">The email and each attachment are saved as files in the Vault, linked to each other.</p>
      <button className="btn" onClick={save} disabled={busy || !vaultId} data-testid="outlook-save-btn">
        {busy ? "Saving..." : `Save email${email.attachments.length ? ` and ${email.attachments.length} attachment${email.attachments.length === 1 ? "" : "s"}` : ""}`}
      </button>
      {!vaultId && <p className="small muted">Pick the matter&apos;s Vault above first.</p>}
      {saved && (
        <div className="wp-answer" data-testid="outlook-saved">
          <b>
            Saved {ok} file{ok === 1 ? "" : "s"}
          </b>
          {saved.files.map((f) => (
            <div key={f.filename} className="small">
              {f.ok ? "✓" : "✗"} {f.filename}
              {f.error && <span className="muted"> · {f.error}</span>}
            </div>
          ))}
          {saved.documentId && (
            <a className="small" href={`/vault/${encodeURIComponent(saved.vaultId)}`} target="_blank" rel="noreferrer">
              Open the Vault
            </a>
          )}
        </div>
      )}
    </div>
  );
}

function AskTab({ email, vaultId, token, run }: TabProps) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ answer: string; sources: Cited[]; notice: string } | null>(null);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    setResult(await run(async () => call<{ answer: string; sources: Cited[]; notice: string }>(token, "/api/outlook/ask", { question, vaultId, email: await emailWithFiles(email) })));
    setBusy(false);
  }

  return (
    <form onSubmit={ask} className="wp-form" data-testid="outlook-ask">
      <textarea value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about this email and its attachments" rows={4} required aria-label="Question" />
      <button className="btn" disabled={busy || !question.trim()}>
        {busy ? "Reading..." : "Ask"}
      </button>
      {result && (
        <div className="wp-answer" data-testid="outlook-answer">
          {result.notice && <div className="alert warn">{result.notice}</div>}
          <Markdown text={result.answer} known={new Set(result.sources.map((s) => s.n))} cite={(n, key) => <sup key={key} className="wp-cite" title={result.sources.find((s) => s.n === n)?.filename}>[{n}]</sup>} />
          <details>
            <summary className="small muted">{result.sources.length} sources</summary>
            {result.sources.map((s) => (
              <div key={s.n} className="wp-source small">
                <b>[{s.n}]</b> {s.filename}
                {s.page > 1 && ` · part ${s.page}`}: <span className="muted">{s.text.slice(0, SOURCE_PREVIEW)}</span>
              </div>
            ))}
          </details>
        </div>
      )}
    </form>
  );
}

function ReplyTab({ email, vaultId, token, run }: TabProps) {
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState("");

  async function write(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await run(async () => call<{ draft: string; notice: string }>(token, "/api/outlook/reply", { instructions, vaultId, email: await emailWithFiles(email) }));
    setDraft(r?.draft ?? "");
    setNotice(r?.notice ?? "");
    setBusy(false);
  }

  return (
    <form onSubmit={write} className="wp-form" data-testid="outlook-reply">
      <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Anything the reply should say (optional)" rows={3} aria-label="Instructions" />
      <button className="btn" disabled={busy}>
        {busy ? "Writing..." : "Draft a reply"}
      </button>
      {draft && (
        <div className="wp-answer" data-testid="outlook-draft">
          {notice && <div className="alert warn">{notice}</div>}
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={10} aria-label="Draft reply" />
          <button type="button" className="btn" onClick={() => run(async () => openReply(draft))} data-testid="outlook-open-reply">
            Open in reply window
          </button>
        </div>
      )}
    </form>
  );
}

const REVIEWABLE = [".pdf", ".docx", ".txt", ".md"];

function ReviewTab({ email, home, token, run }: { email: OpenEmail; home: Home; token: string; run: Runner }) {
  const files = email.attachments.filter((a) => REVIEWABLE.some((x) => a.name.toLowerCase().endsWith(x)));
  const [pick, setPick] = useState(files[0]?.id ?? "");
  const [playbookId, setPlaybookId] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<Review | null>(null);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    const a = files.find((f) => f.id === pick);
    if (!a) return;
    setBusy(true);
    setReview(null);
    setReview(await run(async () => call<Review>(token, "/api/outlook/review", { playbookId: playbookId || undefined, attachment: await attachmentContent(a) })));
    setBusy(false);
  }

  function replyWithIssues() {
    const a = files.find((f) => f.id === pick);
    if (!review || !a) return;
    const base = a.name.includes(".") ? a.name.slice(0, a.name.lastIndexOf(".")) : a.name;
    const top = review.issues.filter((i) => i.severity === "high").map((i) => `- ${i.title}`);
    const text = [`Thanks for sending ${a.name}. Our comments are in the attached issues list.`, top.length ? `The main points:\n${top.join("\n")}` : ""].filter(Boolean).join("\n\n");
    run(async () => openReply(text, { name: `${base} - issues list.docx`, url: review.issuesUrl }));
  }

  if (!files.length) return <p className="small muted">This email has no PDF, Word or text attachment to review.</p>;
  return (
    <div className="wp-form" data-testid="outlook-review">
      <form onSubmit={start} className="wp-form">
        <Select value={pick} onChange={setPick} aria-label="Attachment" options={files.map((f) => ({ value: f.id, label: `${f.name} (${Math.max(1, Math.round(f.size / KB))} KB)` }))} />
        <Select
          value={playbookId}
          onChange={setPlaybookId}
          aria-label="Playbook"
          options={[{ value: "", label: "Playbook: pick by contract type" }, ...home.playbooks.map((p) => ({ value: p.id, label: p.name }))]}
        />
        <button className="btn" disabled={busy}>
          {busy ? "Reviewing..." : "Review attachment"}
        </button>
      </form>
      {review && (
        <div data-testid="outlook-review-results">
          <p className="small muted">
            {review.issues.length} issue{review.issues.length === 1 ? "" : "s"}{review.playbook ? ` · Playbook: ${review.playbook.name}` : ""}
          </p>
          <button className="btn" onClick={replyWithIssues} data-testid="outlook-reply-issues">
            Reply with issues list attached
          </button>
          {review.issues.map((i) => (
            <div key={i.id} className="wp-edit" data-testid="outlook-review-issue">
              <div className="small">
                <span className={`pill ${SEVERITY_PILL[i.severity]}`}>{i.severity}</span> <b>{i.title}</b>
              </div>
              <div className="muted small">{i.reason}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
