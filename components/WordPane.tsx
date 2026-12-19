"use client";

import { useCallback, useEffect, useState } from "react";
import { Markdown } from "./Markdown";
import {
  applyTrackedEdits,
  documentParagraphs,
  goToText,
  inWord,
  insertAtCursor,
  loadOffice,
  selectionText,
  sendToPane,
  signInDialog,
} from "@/lib/office";

const TOKEN_KEY = "wl_word_token";
const UNAUTHORIZED = 401;
const SOURCE_PREVIEW = 200;
const EDIT_PREVIEW = 160;

type Home = {
  user: { name: string; email: string };
  org: { name: string };
  vaults: { id: string; name: string }[];
  prompts: { id: string; title: string; prompt: string }[];
  playbooks: { id: string; name: string }[];
};
type RuleResult = { ruleId: string; clause: string; status: string; quote: string; reason: string; edit: Edit | null; usuallySkipped?: boolean };
type Cited = { n: number; filename: string; page: number; text: string };
type Edit = { find: string; replace: string; reason: string; found: boolean };
type Tab = "review" | "ask" | "edit" | "playbook" | "draft";

class SignedOut extends Error {}

async function readBody(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

async function call<T>(token: string, url: string, body?: unknown, method?: string): Promise<T> {
  const res = await fetch(url, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await readBody(res)) as T & { error?: string };
  if (res.status === UNAUTHORIZED) throw new SignedOut(data.error ?? "Sign in again.");
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status}).`);
  return data;
}

/** The task pane that opens next to a document in Word. */
export function WordPane() {
  const [ready, setReady] = useState(false);
  const [word, setWord] = useState(false);
  const [token, setToken] = useState("");
  const [home, setHome] = useState<Home | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("ask");

  useEffect(() => {
    const start = async () => {
      await loadOffice();
      setWord(inWord());
      setToken(window.localStorage.getItem(TOKEN_KEY) ?? "");
      setReady(true);
    };
    start();
  }, []);

  const signOutLocal = useCallback((message = "") => {
    window.localStorage.removeItem(TOKEN_KEY);
    setToken("");
    setHome(null);
    setError(message);
  }, []);

  // Wrap API calls: a 401 sends the user back to sign-in.
  const run = useCallback(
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

  useEffect(() => {
    if (!token) return;
    const load = async () => setHome(await run(() => call<Home>(token, "/api/word/me")));
    load();
  }, [token, run]);

  async function signIn() {
    setError("");
    try {
      const office = await loadOffice();
      if (!office) throw new Error("Open this panel inside Microsoft Word.");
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
  return (
    <main className="wp" data-testid="word-pane">
      <header className="wp-head">
        <span className="wp-brand">Whitlock</span>
        {home && (
          <span className="wp-who small" data-testid="word-who">
            {home.user.name} · {home.org.name}
            <button className="link" onClick={signOut}>
              Sign out
            </button>
          </span>
        )}
      </header>
      {!word && <div className="alert warn">This panel works inside Microsoft Word. Open Word, then Home → Add-ins → Whitlock.</div>}
      {error && <div className="alert error">{error}</div>}
      {!token && (
        <div className="wp-signin">
          <p>Sign in with your Whitlock account to ask about this document, mark it up, and draft.</p>
          <button className="btn" onClick={signIn} data-testid="word-signin">
            Sign in
          </button>
        </div>
      )}
      {token && !home && !error && <p className="muted">Loading...</p>}
      {home && (
        <>
          <nav className="wp-tabs" role="tablist">
            {(["review", "ask", "edit", "playbook", "draft"] as Tab[]).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
                {TAB_LABEL[t]}
              </button>
            ))}
          </nav>
          {tab === "review" && <ReviewTab home={home} token={token} run={run} />}
          {tab === "ask" && <AskTab home={home} token={token} run={run} />}
          {tab === "edit" && <EditTab token={token} run={run} />}
          {tab === "playbook" && <PlaybookTab home={home} token={token} run={run} />}
          {tab === "draft" && <DraftTab home={home} token={token} run={run} />}
        </>
      )}
    </main>
  );
}

const TAB_LABEL: Record<Tab, string> = { review: "Review", ask: "Ask", edit: "Edit", playbook: "Playbook", draft: "Draft" };
const STATUS_PILL: Record<string, string> = { meets: "green", fallback: "amber", fails: "red", missing: "" };

type Runner = <T>(fn: () => Promise<T>) => Promise<T | null>;

function PromptPicker({ prompts, onPick }: { prompts: Home["prompts"]; onPick: (p: string) => void }) {
  if (!prompts.length) return null;
  return (
    <select
      aria-label="Use a Library prompt"
      value=""
      onChange={(e) => {
        const p = prompts.find((x) => x.id === e.target.value);
        if (p) onPick(p.prompt);
      }}
    >
      <option value="">Use a Library prompt...</option>
      {prompts.map((p) => (
        <option key={p.id} value={p.id}>
          {p.title}
        </option>
      ))}
    </select>
  );
}

function AskTab({ home, token, run }: { home: Home; token: string; run: Runner }) {
  const [question, setQuestion] = useState("");
  const [scope, setScope] = useState<"selection" | "document">("selection");
  const [vaultId, setVaultId] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ answer: string; sources: Cited[] } | null>(null);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    const r = await run(async () => {
      const text = scope === "selection" ? await selectionText() : (await documentParagraphs()).join("\n");
      if (scope === "selection" && !text.trim() && !vaultId) throw new Error("Select some text first, or ask about the whole document.");
      return call<{ answer: string; sources: Cited[] }>(token, "/api/word/ask", { question, text, scope, vaultId });
    });
    setResult(r);
    setBusy(false);
  }

  return (
    <form onSubmit={ask} className="wp-form" data-testid="word-ask">
      <div className="wp-seg" role="radiogroup" aria-label="What to read">
        <label>
          <input type="radio" checked={scope === "selection"} onChange={() => setScope("selection")} /> Selected text
        </label>
        <label>
          <input type="radio" checked={scope === "document"} onChange={() => setScope("document")} /> Whole document
        </label>
      </div>
      <select aria-label="Also search a Vault" value={vaultId} onChange={(e) => setVaultId(e.target.value)}>
        <option value="">No Vault</option>
        {home.vaults.map((v) => (
          <option key={v.id} value={v.id}>
            Also search: {v.name}
          </option>
        ))}
      </select>
      <PromptPicker prompts={home.prompts} onPick={setQuestion} />
      <textarea value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about this clause or document" rows={4} required aria-label="Question" />
      <button className="btn" disabled={busy || !question.trim()}>
        {busy ? "Reading..." : "Ask"}
      </button>
      {result && (
        <div className="wp-answer" data-testid="word-answer">
          <Markdown text={result.answer} cite={(n, key) => <sup key={key} className="wp-cite" title={result.sources.find((s) => s.n === n)?.filename}>[{n}]</sup>} />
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

function EditTab({ token, run }: { token: string; run: Runner }) {
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [edits, setEdits] = useState<Edit[] | null>(null);
  const [applied, setApplied] = useState<boolean[] | null>(null);

  async function plan(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setEdits(null);
    setApplied(null);
    const r = await run(async () => call<{ edits: Edit[] }>(token, "/api/word/redline", { instructions, paragraphs: await documentParagraphs() }));
    setEdits(r?.edits ?? null);
    setBusy(false);
  }

  async function apply() {
    if (!edits) return;
    setBusy(true);
    const usable = edits.filter((x) => x.found);
    const r = await run(() => applyTrackedEdits(usable));
    setApplied(r);
    setBusy(false);
  }

  const usable = edits?.filter((x) => x.found) ?? [];
  const done = applied?.filter(Boolean).length ?? 0;
  return (
    <div className="wp-form" data-testid="word-edit">
      <form onSubmit={plan} className="wp-form">
        <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={4} required aria-label="Edit instructions" placeholder="e.g. Make the indemnity mutual and cap liability at fees paid" />
        <button className="btn" disabled={busy || !instructions.trim()}>
          {busy && !edits ? "Planning edits..." : "Suggest edits"}
        </button>
      </form>
      {edits && (
        <div data-testid="word-edits">
          {!edits.length && <p className="muted small">No edits needed.</p>}
          {edits.map((x, i) => (
            <div key={i} className={`wp-edit${x.found ? "" : " off"}`}>
              <div className="small">
                <del>{x.find.slice(0, EDIT_PREVIEW)}</del> {x.replace && <ins>{x.replace.slice(0, EDIT_PREVIEW)}</ins>}
              </div>
              <div className="muted small">{x.found ? x.reason : "Could not find this text in the document."}</div>
            </div>
          ))}
          {usable.length > 0 && !applied && (
            <button className="btn" onClick={apply} disabled={busy} data-testid="word-apply">
              Apply {usable.length} {usable.length === 1 ? "edit" : "edits"} as tracked changes
            </button>
          )}
          {applied && (
            <div className="alert success" data-testid="word-applied">
              {done} of {applied.length} applied as tracked changes, each with a comment. Review them in Word (Review → Accept or Reject).
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PlaybookTab({ home, token, run }: { home: Home; token: string; run: Runner }) {
  const [playbookId, setPlaybookId] = useState(home.playbooks[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<RuleResult[] | null>(null);
  const [applied, setApplied] = useState<Record<number, boolean>>({});
  const [skipped, setSkipped] = useState<Record<number, boolean>>({});

  /** Count which fixes were applied or skipped, for the playbook's stats. Counting is best effort. */
  async function tell(items: { r: RuleResult; i: number }[], accepted: boolean) {
    const choices = items.filter(({ r }) => r.ruleId).map(({ r }) => ({ ruleId: r.ruleId, accepted }));
    if (!choices.length) return;
    try {
      await call(token, "/api/word/playbook/choices", { playbookId, choices });
    } catch {
      // Applying the fix matters more than the count.
    }
  }

  async function check(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResults(null);
    setApplied({});
    setSkipped({});
    const r = await run(async () => call<{ results: RuleResult[] }>(token, "/api/word/playbook", { playbookId, paragraphs: await documentParagraphs() }));
    setResults(r?.results ?? null);
    setBusy(false);
  }

  const fixable = (results ?? []).map((r, i) => ({ r, i })).filter(({ r, i }) => r.edit?.found && !applied[i] && !skipped[i]);

  async function apply(items: { r: RuleResult; i: number }[]) {
    setBusy(true);
    const done = await run(() => applyTrackedEdits(items.map(({ r }) => r.edit as Edit)));
    if (done) setApplied((a) => items.reduce((acc, { i }, k) => ({ ...acc, [i]: done[k] }), a));
    if (done) await tell(items.filter((_, k) => done[k]), true);
    setBusy(false);
  }

  async function skip(item: { r: RuleResult; i: number }) {
    setSkipped((s) => ({ ...s, [item.i]: true }));
    await tell([item], false);
  }

  if (!home.playbooks.length) return <p className="muted small">Your firm has no playbooks yet. Make one in Whitlock under Library → Playbooks.</p>;
  return (
    <div className="wp-form" data-testid="word-playbook">
      <form onSubmit={check} className="wp-form">
        <select value={playbookId} onChange={(e) => setPlaybookId(e.target.value)} aria-label="Playbook">
          {home.playbooks.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button className="btn" disabled={busy || !playbookId}>
          {busy && !results ? "Checking..." : "Check this document"}
        </button>
      </form>
      {results && (
        <div data-testid="word-pb-results">
          {results.map((r, i) => (
            <div key={r.ruleId || i} className="wp-edit" data-testid="word-pb-result">
              <div className="small">
                <span className={`pill ${STATUS_PILL[r.status] ?? ""}`}>{r.status}</span> <b>{r.clause}</b>
                {r.usuallySkipped && <span className="muted"> · usually skipped</span>}
              </div>
              <div className="muted small">{r.reason}</div>
              {r.edit?.found && (
                <>
                  <div className="small">
                    <del>{r.edit.find.slice(0, EDIT_PREVIEW)}</del> {r.edit.replace && <ins>{r.edit.replace.slice(0, EDIT_PREVIEW)}</ins>}
                  </div>
                  {applied[i] && <span className="small muted">Applied as a tracked change</span>}
                  {skipped[i] && <span className="small muted">Skipped</span>}
                  {!applied[i] && !skipped[i] && (
                    <span className="row">
                      <button className="btn secondary sm" onClick={() => apply([{ r, i }])} disabled={busy}>
                        Apply
                      </button>
                      <button className="btn ghost sm" onClick={() => skip({ r, i })} disabled={busy} data-testid="word-pb-skip">
                        Skip
                      </button>
                    </span>
                  )}
                </>
              )}
            </div>
          ))}
          {fixable.length > 1 && (
            <button className="btn" onClick={() => apply(fixable)} disabled={busy} data-testid="word-pb-apply-all">
              Apply all {fixable.length} fixes as tracked changes
            </button>
          )}
        </div>
      )}
    </div>
  );
}

type ReviewIssue = {
  id: string;
  source: "playbook" | "risk" | "proofread";
  severity: "high" | "medium" | "low";
  title: string;
  quote: string;
  reason: string;
  edit: Edit | null;
  ruleId: string | null;
  usuallySkipped?: boolean;
};
const SEVERITY_PILL: Record<string, string> = { high: "red", medium: "amber", low: "" };
const SOURCE_WORD: Record<string, string> = { playbook: "Playbook", risk: "Risk", proofread: "Proofread" };

/** One button: playbook, risks and proofread for the open document. */
function ReviewTab({ home, token, run }: { home: Home; token: string; run: Runner }) {
  const [playbookId, setPlaybookId] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<{ issues: ReviewIssue[]; playbook: { id: string; name: string } | null } | null>(null);
  const [done, setDone] = useState<Record<string, "applied" | "skipped">>({});

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setReview(null);
    setDone({});
    const r = await run(async () =>
      call<{ issues: ReviewIssue[]; playbook: { id: string; name: string } | null }>(token, "/api/word/review", { playbookId: playbookId || undefined, paragraphs: await documentParagraphs() }),
    );
    setReview(r);
    setBusy(false);
  }

  /** Count playbook fixes applied or skipped. Best effort. */
  async function tell(items: ReviewIssue[], accepted: boolean) {
    const choices = items.filter((i) => i.source === "playbook" && i.ruleId).map((i) => ({ ruleId: i.ruleId, accepted }));
    if (!choices.length || !review?.playbook) return;
    try {
      await call(token, "/api/word/playbook/choices", { playbookId: review.playbook.id, choices });
    } catch {
      // Applying the fix matters more than the count.
    }
  }

  const open = (review?.issues ?? []).filter((i) => i.edit?.found && !done[i.id] && !i.usuallySkipped);

  async function apply(items: ReviewIssue[]) {
    setBusy(true);
    const result = await run(() => applyTrackedEdits(items.map((i) => i.edit as Edit)));
    if (result) {
      setDone((d) => items.reduce((acc, i, k) => (result[k] ? { ...acc, [i.id]: "applied" as const } : acc), d));
      await tell(items.filter((_, k) => result[k]), true);
    }
    setBusy(false);
  }

  async function skip(issue: ReviewIssue) {
    setDone((d) => ({ ...d, [issue.id]: "skipped" }));
    await tell([issue], false);
  }

  return (
    <div className="wp-form" data-testid="word-review">
      <form onSubmit={start} className="wp-form">
        <select value={playbookId} onChange={(e) => setPlaybookId(e.target.value)} aria-label="Playbook">
          <option value="">Playbook: pick by contract type</option>
          {home.playbooks.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button className="btn" disabled={busy}>
          {busy && !review ? "Reviewing..." : "Review this document"}
        </button>
      </form>
      {review && (
        <div data-testid="word-review-results">
          <p className="small muted">
            {review.issues.length} issues{review.playbook ? ` · Playbook: ${review.playbook.name}` : ""}
          </p>
          {review.issues.map((i) => (
            <div key={i.id} className="wp-edit" data-testid="word-review-issue">
              <div className="small">
                <span className={`pill ${SEVERITY_PILL[i.severity]}`}>{i.severity}</span> <span className="muted">{SOURCE_WORD[i.source]}</span> <b>{i.title}</b>
              </div>
              <div className="muted small">{i.reason}</div>
              {(i.edit?.find || i.quote) && (
                <button className="btn ghost sm" onClick={() => run(() => goToText(i.edit?.find || i.quote))}>
                  Show in document
                </button>
              )}
              {i.edit?.found && (
                <>
                  <div className="small">
                    <del>{i.edit.find.slice(0, EDIT_PREVIEW)}</del> {i.edit.replace && <ins>{i.edit.replace.slice(0, EDIT_PREVIEW)}</ins>}
                  </div>
                  {done[i.id] === "applied" && <span className="small muted">Applied as a tracked change</span>}
                  {done[i.id] === "skipped" && <span className="small muted">Skipped</span>}
                  {!done[i.id] && (
                    <span className="row">
                      <button className="btn secondary sm" onClick={() => apply([i])} disabled={busy}>
                        Apply
                      </button>
                      <button className="btn ghost sm" onClick={() => skip(i)} disabled={busy}>
                        Skip
                      </button>
                    </span>
                  )}
                </>
              )}
            </div>
          ))}
          {open.length > 1 && (
            <button className="btn" onClick={() => apply(open)} disabled={busy} data-testid="word-review-apply-all">
              Apply all {open.length} fixes as tracked changes
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function DraftTab({ home, token, run }: { home: Home; token: string; run: Runner }) {
  const [request, setRequest] = useState("");
  const [useSelection, setUseSelection] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [inserted, setInserted] = useState(false);

  async function write(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setDraft("");
    setInserted(false);
    const r = await run(async () => call<{ draft: string }>(token, "/api/word/draft", { request, text: useSelection ? await selectionText() : "" }));
    setDraft(r?.draft ?? "");
    setBusy(false);
  }

  async function insert() {
    const ok = await run(async () => {
      await insertAtCursor(draft);
      return true;
    });
    setInserted(Boolean(ok));
  }

  return (
    <div className="wp-form" data-testid="word-draft">
      <form onSubmit={write} className="wp-form">
        <PromptPicker prompts={home.prompts} onPick={setRequest} />
        <textarea value={request} onChange={(e) => setRequest(e.target.value)} rows={4} required aria-label="What to draft" placeholder="e.g. A mutual confidentiality clause, two years" />
        <label className="small">
          <input type="checkbox" checked={useSelection} onChange={(e) => setUseSelection(e.target.checked)} /> Use the selected text as context
        </label>
        <button className="btn" disabled={busy || !request.trim()}>
          {busy ? "Drafting..." : "Draft"}
        </button>
      </form>
      {draft && (
        <div className="wp-answer" data-testid="word-draft-text">
          <Markdown text={draft} />
          <button className="btn" onClick={insert} data-testid="word-insert">
            Insert at cursor
          </button>
          {inserted && <div className="alert success">Inserted.</div>}
        </div>
      )}
    </div>
  );
}

/** Runs in the sign-in dialog: get a token with the session cookie and hand it to the pane. */
export function WordSignin({ name, firm }: { name: string; firm: string }) {
  const [status, setStatus] = useState("Signing in...");
  useEffect(() => {
    const go = async () => {
      try {
        const res = await fetch("/api/word/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        const data = (await res.json()) as { token?: string; error?: string };
        if (!res.ok || !data.token) throw new Error(data.error ?? "Sign-in failed.");
        const office = await loadOffice();
        if (!office) throw new Error("Open this from the Whitlock panel in Word.");
        sendToPane(office, data.token);
        setStatus("Signed in. You can close this window.");
      } catch (err) {
        setStatus((err as Error).message);
      }
    };
    go();
  }, []);
  return (
    <main className="wp" data-testid="word-signin-dialog">
      <span className="wp-brand">Whitlock</span>
      <p>
        {name} · {firm}
      </p>
      <p className="muted">{status}</p>
    </main>
  );
}
