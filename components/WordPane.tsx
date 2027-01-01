"use client";

import { useCallback, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { Markdown } from "./Markdown";
import {
  applyTrackedEdits,
  skippedNote,
  type EditOutcome,
  documentBase64,
  documentName,
  documentParagraphs,
  goToText,
  inWord,
  insertAtCursor,
  loadOffice,
  selectionText,
  sendToPane,
  signInDialog,
} from "@/lib/office";
import { call, SignedOut } from "@/lib/addin-client";
import { WHY_TEXT, type Why } from "@/lib/textmatch";
import { Select } from "./Select";

const TOKEN_KEY = "wl_word_token";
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
type Edit = { find: string; replace: string; reason: string; found: boolean; why?: Why | null };
type Tab = "review" | "ask" | "edit" | "playbook" | "draft" | "clauses" | "save";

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
        <span className="wp-brand"><Logo /></span>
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
            {(["review", "ask", "edit", "playbook", "draft", "clauses", "save"] as Tab[]).map((t) => (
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
          {tab === "clauses" && <ClausesTab token={token} run={run} />}
          {tab === "save" && <SaveTab token={token} run={run} />}
        </>
      )}
    </main>
  );
}

const TAB_LABEL: Record<Tab, string> = { review: "Review", ask: "Ask", edit: "Edit", playbook: "Playbook", draft: "Draft", clauses: "Clauses", save: "Save" };
const STATUS_PILL: Record<string, string> = { meets: "green", fallback: "amber", fails: "red", missing: "", unchecked: "purple" };

type Runner = <T>(fn: () => Promise<T>) => Promise<T | null>;

function PromptPicker({ prompts, onPick }: { prompts: Home["prompts"]; onPick: (p: string) => void }) {
  if (!prompts.length) return null;
  return (
    <Select
      aria-label="Use a Library prompt"
      value=""
      onChange={(v) => {
        const p = prompts.find((x) => x.id === v);
        if (p) onPick(p.prompt);
      }}
      placeholder="Use a Library prompt..."
      options={prompts.map((p) => ({ value: p.id, label: p.title }))}
    />
  );
}

function AskTab({ home, token, run }: { home: Home; token: string; run: Runner }) {
  const [question, setQuestion] = useState("");
  const [scope, setScope] = useState<"selection" | "document">("selection");
  const [vaultId, setVaultId] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ answer: string; sources: Cited[]; notice: string } | null>(null);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    const r = await run(async () => {
      const text = scope === "selection" ? await selectionText() : (await documentParagraphs()).join("\n");
      if (scope === "selection" && !text.trim() && !vaultId) throw new Error("Select some text first, or ask about the whole document.");
      return call<{ answer: string; sources: Cited[]; notice: string }>(token, "/api/word/ask", { question, text, scope, vaultId });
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
      <Select
        aria-label="Also search a Vault"
        value={vaultId}
        onChange={setVaultId}
        options={[{ value: "", label: "No Vault" }, ...home.vaults.map((v) => ({ value: v.id, label: `Also search: ${v.name}` }))]}
      />
      <PromptPicker prompts={home.prompts} onPick={setQuestion} />
      <textarea value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about this clause or document" rows={4} required aria-label="Question" />
      <button className="btn" disabled={busy || !question.trim()}>
        {busy ? "Reading..." : "Ask"}
      </button>
      {result && (
        <div className="wp-answer" data-testid="word-answer">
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

function EditTab({ token, run }: { token: string; run: Runner }) {
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [edits, setEdits] = useState<Edit[] | null>(null);
  const [applied, setApplied] = useState<EditOutcome[] | null>(null);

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
  const done = applied?.filter((o) => o === "applied").length ?? 0;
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
              <div className="muted small">{x.found ? x.reason : `${WHY_TEXT[x.why ?? "missing"]}, so please make this change by hand.`}</div>
            </div>
          ))}
          {usable.length > 0 && !applied && (
            <button className="btn" onClick={apply} disabled={busy} data-testid="word-apply">
              Apply {usable.length} {usable.length === 1 ? "edit" : "edits"} as tracked changes
            </button>
          )}
          {applied && (
            <div className="alert success" data-testid="word-applied">
              {done} of {applied.length} applied as tracked changes, each with a comment. Review them in Word (Review → Accept or Reject). {skippedNote(applied)}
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
  const [note, setNote] = useState("");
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
    if (done) {
      setApplied((a) => items.reduce((acc, { i }, k) => ({ ...acc, [i]: done[k] === "applied" }), a));
      setNote(skippedNote(done));
      await tell(items.filter((_, k) => done[k] === "applied"), true);
    }
    setBusy(false);
  }

  async function skip(item: { r: RuleResult; i: number }) {
    setSkipped((s) => ({ ...s, [item.i]: true }));
    await tell([item], false);
  }

  if (!home.playbooks.length) return <p className="muted small">Your firm has no playbooks yet. Make one in Whitlock under Library → Playbooks.</p>;
  return (
    <div className="wp-form" data-testid="word-playbook">
      {note && <div className="alert warn">{note}</div>}
      <form onSubmit={check} className="wp-form">
        <Select value={playbookId} onChange={setPlaybookId} aria-label="Playbook" options={home.playbooks.map((p) => ({ value: p.id, label: p.name }))} />
        <button className="btn" disabled={busy || !playbookId}>
          {busy && !results ? "Checking..." : "Check this document"}
        </button>
      </form>
      {results && (
        <div data-testid="word-pb-results">
          {results.map((r, i) => (
            <div key={r.ruleId || i} className="wp-edit" data-testid="word-pb-result">
              <div className="small">
                <span className={`pill ${STATUS_PILL[r.status] ?? ""}`}>{r.status === "unchecked" ? "needs review" : r.status}</span> <b>{r.clause}</b>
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
  const [note, setNote] = useState("");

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
      setNote(skippedNote(result));
      setDone((d) => items.reduce((acc, i, k) => (result[k] === "applied" ? { ...acc, [i.id]: "applied" as const } : acc), d));
      await tell(items.filter((_, k) => result[k] === "applied"), true);
    }
    setBusy(false);
  }

  async function skip(issue: ReviewIssue) {
    setDone((d) => ({ ...d, [issue.id]: "skipped" }));
    await tell([issue], false);
  }

  return (
    <div className="wp-form" data-testid="word-review">
      {note && <div className="alert warn">{note}</div>}
      <form onSubmit={start} className="wp-form">
        <Select
          value={playbookId}
          onChange={setPlaybookId}
          aria-label="Playbook"
          options={[{ value: "", label: "Playbook: pick by contract type" }, ...home.playbooks.map((p) => ({ value: p.id, label: p.name }))]}
        />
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
  const [notice, setNotice] = useState("");
  const [inserted, setInserted] = useState(false);

  async function write(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setDraft("");
    setInserted(false);
    const r = await run(async () => call<{ draft: string; notice: string }>(token, "/api/word/draft", { request, text: useSelection ? await selectionText() : "" }));
    setDraft(r?.draft ?? "");
    setNotice(r?.notice ?? "");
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
          {notice && <div className="alert warn">{notice}</div>}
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
        if (!office) throw new Error("Open this from the Whitlock panel in Word or Outlook.");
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
      <span className="wp-brand"><Logo /></span>
      <p>
        {name} · {firm}
      </p>
      <p className="muted">{status}</p>
    </main>
  );
}

type LibClause = { id: string; name: string; kind: string; notes: string; body: string };
type Fitted = { text: string; changes: { from: string; to: string }[] };

/** The firm's clause library: insert a clause with this document's defined terms, or save the selection as one. */
function ClausesTab({ token, run }: { token: string; run: Runner }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<LibClause[] | null>(null);
  const [busy, setBusy] = useState("");
  const [fitted, setFitted] = useState<Record<string, Fitted>>({});
  const [name, setName] = useState("");
  const [kind, setKind] = useState("");
  const [saved, setSaved] = useState("");

  async function search(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy("search");
    const r = await run(() => call<{ clauses: LibClause[] }>(token, `/api/word/clauses?q=${encodeURIComponent(q)}`));
    setList(r?.clauses ?? []);
    setBusy("");
  }

  async function insert(c: LibClause) {
    setBusy(c.id);
    const r = await run(async () => {
      const fit = await call<Fitted>(token, `/api/word/clauses/${c.id}/fit`, { text: (await documentParagraphs()).join("\n") });
      await insertAtCursor(fit.text);
      return fit;
    });
    if (r) setFitted((f) => ({ ...f, [c.id]: r }));
    setBusy("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy("save");
    setSaved("");
    const r = await run(async () => {
      const body = await selectionText();
      if (!body.trim()) throw new Error("Select the clause text in the document first.");
      return call<{ clause: LibClause }>(token, "/api/word/clauses", { name, kind, body });
    });
    if (r) {
      setSaved(r.clause.name);
      setName("");
      setKind("");
    }
    setBusy("");
  }

  return (
    <div className="wp-form" data-testid="word-clauses">
      <form onSubmit={search} className="wp-form">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the clause library" aria-label="Search clauses" />
        <button className="btn" disabled={busy === "search"}>
          {busy === "search" ? "Searching..." : "Search"}
        </button>
      </form>
      {list && !list.length && <p className="small muted">No clause matched.</p>}
      {list?.map((c) => (
        <div key={c.id} className="wp-edit" data-testid="word-clause">
          <div className="small">
            <b>{c.name}</b> {c.kind && <span className="muted">· {c.kind}</span>}
          </div>
          {c.notes && <div className="small muted">{c.notes}</div>}
          <div className="small">{c.body.slice(0, EDIT_PREVIEW)}{c.body.length > EDIT_PREVIEW ? "..." : ""}</div>
          <button className="btn sm" onClick={() => insert(c)} disabled={!!busy}>
            {busy === c.id ? "Inserting..." : "Insert at cursor"}
          </button>
          {fitted[c.id] && (
            <div className="small muted" data-testid="word-clause-fitted">
              Inserted.{" "}
              {fitted[c.id].changes.length
                ? `Changed to this document's terms: ${fitted[c.id].changes.map((x) => `${x.from} → ${x.to}`).join(", ")}.`
                : "No defined terms needed changing."}
            </div>
          )}
        </div>
      ))}
      <form onSubmit={save} className="wp-form wp-save-clause">
        <b className="small">Save the selected text as a clause</b>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Clause name" required maxLength={120} />
        <input value={kind} onChange={(e) => setKind(e.target.value)} placeholder="Type, like Indemnity" aria-label="Clause type" maxLength={60} />
        <button className="btn secondary" disabled={busy === "save"}>
          {busy === "save" ? "Saving..." : "Save clause"}
        </button>
        {saved && <p className="small muted">Saved &quot;{saved}&quot; to the clause library.</p>}
      </form>
    </div>
  );
}

type SaveTarget = { id: string; filename: string; vault: string; label: string | null; provider: "imanage" | "netdocuments" | null };
const DMS_LABEL: Record<string, string> = { imanage: "iManage", netdocuments: "NetDocuments" };

/** Save the open document (redlines included) as a new version in Whitlock and in iManage or NetDocuments. */
function SaveTab({ token, run }: { token: string; run: Runner }) {
  const [initial] = useState(() => {
    const name = documentName();
    const dot = name.lastIndexOf(".");
    return dot > 0 ? name.slice(0, dot) : name;
  });
  const [q, setQ] = useState(initial);
  const [list, setList] = useState<SaveTarget[] | null>(null);
  const [busy, setBusy] = useState("");
  const [saved, setSaved] = useState("");

  const search = useCallback(
    async (text: string) => {
      const r = await run(() => call<{ files: SaveTarget[] }>(token, `/api/word/dms?q=${encodeURIComponent(text)}`));
      setList(r?.files ?? []);
    },
    [run, token],
  );

  // Search once with the document's own name; later searches come from the form.
  useEffect(() => {
    const first = async () => search(initial);
    first();
  }, [search, initial]);

  async function save(t: SaveTarget) {
    setBusy(t.id);
    setSaved("");
    const r = await run(async () => call<{ label: string; whitlockVersion: number; created: boolean }>(token, "/api/word/save", { documentId: t.id, data: await documentBase64() }));
    if (r) {
      setSaved(`Saved as ${r.label}${r.created ? " (a new document)" : ""}. Whitlock version ${r.whitlockVersion}.`);
      setList((old) => old?.map((x) => (x.id === t.id ? { ...x, label: r.label } : x)) ?? null);
    }
    setBusy("");
  }

  return (
    <section data-testid="word-save">
      <p className="small muted">Save this document, with its tracked changes, as a new version of a file from iManage or NetDocuments.</p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void search(q);
        }}
      >
        <input type="text" className="grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="File name" aria-label="Find the file" />
        <button className="btn secondary" type="submit">
          Find
        </button>
      </form>
      {saved && (
        <div className="alert success" data-testid="word-saved">
          {saved}
        </div>
      )}
      {list?.length === 0 && <p className="small muted">No matching Word files from iManage or NetDocuments.</p>}
      {list?.map((t) => (
        <div key={t.id} className="wp-edit" data-testid="word-save-target">
          <div>
            <b>{t.filename}</b>
          </div>
          <div className="small muted">
            {t.vault}
            {t.label ? ` · ${t.label}` : t.provider ? ` · ${DMS_LABEL[t.provider]}` : " · new document in the matter workspace"}
          </div>
          <button className="btn sm" disabled={Boolean(busy)} onClick={() => void save(t)} data-testid="word-save-btn">
            {busy === t.id ? "Saving..." : "Save as new version"}
          </button>
        </div>
      ))}
    </section>
  );
}
