"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import {
  Archive,
  ArrowLeft,
  Check,
  ChevronRight,
  CircleCheck,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Landmark,
  Link2,
  MoreHorizontal,
  PanelRight,
  PenLine,
  Share2,
  Trash2,
  Users, Plug, BookMarked } from "lucide-react";
import { api } from "@/lib/client";
import { Markdown } from "./Markdown";
import { Composer, SOURCE_ICONS, type Mode, type OutsideSources } from "./Composer";
import { OUTSIDE, OUTSIDE_NAMES } from "@/lib/sources";
import { TranslateText } from "./Translate";
import { DocPanel, type DocTarget } from "./DocPanel";
import { SavePromptButton } from "./PromptDialog";
import { SaveFiling } from "./SaveFiling";
import { AddToSpace } from "./Spaces";
import { DraftPanel } from "./DraftPanel";
import { CitationCheck } from "./CitationCheck";
import { PlanCard, planActive, TaskNotes, type PlanData, type UsageNow } from "./PlanCard";
import type { Speed } from "./Composer";
import { confirmBox } from "./Confirm";

export type Source = {
  n: number;
  documentId: string;
  vaultId: string;
  filename: string;
  page: number;
  text: string;
  kind?: "vault" | "web" | "filing" | "case" | "eulaw" | "statute" | "app" | "clause";
  url?: string;
  whole?: boolean;
};
export type AgentStep = { kind: string; text: string; detail?: string };
export type Message = { id: string; role: "user" | "assistant"; content: string; sources: Source[]; steps: AgentStep[]; mode: Mode };
type LiveStep = { text: string; detail?: string; done: boolean };
type Pending = { question: string; steps: LiveStep[]; text: string };
type FirstMessage = { message: string; mode: Mode; sources?: OutsideSources; speed?: Speed; plan?: boolean };
const POLL_MS = 2500;
type Draft = { title: string; markdown: string };

type Props = {
  chat: {
    id: string;
    title: string;
    vault_id: string | null;
    vault_name: string | null;
    created_at: string;
    shared: boolean;
    sources: OutsideSources;
    owner_name?: string;
    /** The matter the thread is filed under, for "Add to Space". */
    matter_id?: string | null;
  };
  messages: Message[];
  demo: boolean;
  /** Firm-allowed outside sources. */
  allowed: OutsideSources;
  /** A shared thread opened by someone else: no composer, no menu. */
  readOnly?: boolean;
  /** Can this user save files to the chat's Vault? */
  canSave?: boolean;
  /** Vaults the user can add files to, for saving SEC filings. */
  saveVaults?: { id: string; name: string }[];
  /** Plans in this thread, oldest first. */
  plans?: PlanData[];
};

const QUOTE_CHARS = 400;
const COPIED_MS = 1500;
const DRAFT_TITLE_CHARS = 60;

const STEP_ICONS: Record<string, typeof Globe> = { web: Globe, filing: Landmark, case: SOURCE_ICONS.caselaw, eulaw: SOURCE_ICONS.eulaw, statute: SOURCE_ICONS.statutes, app: Plug, clause: BookMarked };

export function ThreadView({ chat, messages: initial, demo, allowed, readOnly = false, canSave = false, saveVaults = [], plans: initialPlans = [] }: Props) {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>(initial);
  const [plans, setPlans] = useState<PlanData[]>(initialPlans);
  const [usage, setUsage] = useState<UsageNow | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [lastSteps, setLastSteps] = useState<LiveStep[]>([]);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState(!!chat.vault_id || initialPlans.some((p) => planActive(p.status)));
  const [doc, setDoc] = useState<DocTarget | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState("");
  const [shared, setShared] = useState(chat.shared);
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length, pending?.text, pending?.steps.length]);

  // Running plans: check on them until they finish, then show the answer.
  const activeIds = plans
    .filter((p) => planActive(p.status))
    .map((p) => p.id)
    .join(",");
  const latestPlan = plans.at(-1)?.id ?? "";
  useEffect(() => {
    if (!latestPlan) return;
    const check = async () => {
      try {
        const ids = activeIds ? activeIds.split(",") : [latestPlan];
        const views = await Promise.all(ids.map((id) => api<{ plan: PlanData; usage: UsageNow }>(`/api/plans/${id}`)));
        setUsage(views[0]?.usage ?? null);
        setPlans((all) => all.map((p) => views.find((v) => v.plan.id === p.id)?.plan ?? p));
        if (views.some((v) => !planActive(v.plan.status))) {
          const r = await api<{ messages: Message[] }>(`/api/chats/${chat.id}`);
          setMessages(r.messages);
        }
      } catch {
        // Try again on the next tick.
      }
    };
    check();
    if (!activeIds) return;
    const t = setInterval(check, POLL_MS);
    return () => clearInterval(t);
  }, [activeIds, latestPlan, chat.id]);

  function updatePlan(p: PlanData) {
    setPlans((all) => all.map((x) => (x.id === p.id ? p : x)));
    if (planActive(p.status)) setPanel(true);
  }

  async function startPlan(question: string, mode: Mode, sources: OutsideSources | undefined, speed: Speed) {
    setError("");
    setPending({ question, steps: [{ text: "Writing a plan", done: false }], text: "" });
    try {
      const r = await api<{ plan: PlanData }>(`/api/chats/${chat.id}/plans`, { body: { message: question, mode, sources, speed } });
      setMessages((m) => [...m, { id: r.plan.message_id ?? `u-${Date.now()}`, role: "user", content: question, sources: [], steps: [], mode }]);
      setPlans((all) => [...all, r.plan]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(null);
    }
  }

  // A new thread: the home page left the first message in sessionStorage.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const key = `wl-first-${chat.id}`;
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (!raw || initial.length) return;
    const first = parseFirst(raw);
    if (first) send(first.message, first.mode, first.sources, first.speed, first.plan);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(question: string, mode: Mode, sources?: OutsideSources, speed: Speed = "standard", plan = false) {
    if (pending) return;
    if (plan) return startPlan(question, mode, sources, speed);
    setError("");
    setPending({ question, steps: [], text: "" });
    const update = (fn: (p: Pending) => Pending) => setPending((cur) => (cur ? fn(cur) : cur));
    const ctrl = new AbortController();
    abort.current = ctrl;
    const state = { text: "", steps: [] as LiveStep[], finished: false };
    const addStep = (s: LiveStep) => {
      state.steps = [...state.steps.map((x) => ({ ...x, done: true })), s];
      update((c) => ({ ...c, steps: state.steps }));
    };
    const handle = (ev: StreamEvent) => {
      if (ev.type === "status") addStep({ text: ev.text, done: false });
      if (ev.type === "files") addStep({ text: `Read ${ev.files.length} ${ev.files.length === 1 ? "file" : "files"}`, done: true });
      if (ev.type === "step") addStep({ text: ev.step.text, detail: ev.step.detail, done: true });
      if (ev.type === "delta") {
        state.text += ev.text;
        update((c) => ({ ...c, text: state.text }));
      }
      if (ev.type === "retract") {
        state.text = "";
        update((c) => ({ ...c, text: "" }));
      }
      if (ev.type === "done") {
        state.finished = true;
        setLastSteps(state.steps.map((s) => ({ ...s, done: true })));
        setMessages((m) => [
          ...m,
          { id: `u-${Date.now()}`, role: "user", content: question, sources: [], steps: [], mode },
          { id: `a-${Date.now()}`, role: "assistant", content: ev.content, sources: ev.sources, steps: ev.steps, mode },
        ]);
      }
      if (ev.type === "error") throw new Error(ev.error);
    };
    try {
      const res = await fetch(`/api/chats/${chat.id}/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question, mode, sources, speed }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? `Request failed (${res.status}).`);
      }
      await readLines(res.body, (line) => handle(JSON.parse(line) as StreamEvent));
      if (!state.finished) throw new Error("The answer stopped early. Please try again.");
    } catch (err) {
      const stopped = (err as Error).name === "AbortError";
      setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "user", content: question, sources: [], steps: [], mode }]);
      setError(stopped ? "Stopped. The answer may still be saved; reload to see it." : (err as Error).message);
    } finally {
      abort.current = null;
      setPending(null);
      router.refresh();
    }
  }

  function openSource(s: Source) {
    if (s.url) {
      window.open(s.url, "_blank", "noopener,noreferrer");
      return;
    }
    setDraft(null);
    setDoc({ documentId: s.documentId, vaultId: s.vaultId, filename: s.filename, page: s.page, quote: s.whole ? "" : s.text.slice(0, QUOTE_CHARS) });
  }

  function cite(m: Message) {
    return (n: number, key: string) => {
      const s = m.sources.find((x) => x.n === n);
      if (!s) {
        return (
          <span key={key} className="cite">
            {n}
          </span>
        );
      }
      const where = s.url ? s.url : `${s.filename}, page ${s.page}`;
      return (
        <button key={key} className={`cite ${s.url ? "web" : ""}`} onClick={() => openSource(s)} title={where}>
          {n}
        </button>
      );
    };
  }

  async function copy(id: string, text: string) {
    // The browser can refuse clipboard access; copying is a nice-to-have.
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    setCopied(id);
    setTimeout(() => setCopied(""), COPIED_MS);
  }

  async function remove() {
    if (!(await confirmBox("Delete this thread?", "Delete"))) return;
    await api(`/api/chats/${chat.id}`, { method: "DELETE" });
    router.push("/chat");
    router.refresh();
  }

  async function toggleShare() {
    const next = !shared;
    await api(`/api/chats/${chat.id}`, { method: "PATCH", body: { shared: next } });
    setShared(next);
    setMenu(false);
    if (next) await copy("link", window.location.href);
  }

  function openDraft(m: Message) {
    setDoc(null);
    setDraft({ title: draftTitle(m.content, chat.title), markdown: m.content });
  }

  // Every cited source in the thread, once per file or link.
  const allSources = Array.from(
    new Map(messages.flatMap((m) => m.sources).map((s) => [s.url ?? s.documentId, s])).values(),
  );
  const liveSteps = pending?.steps ?? lastSteps;
  const sidePanel = doc || draft ? "with-doc" : "";
  const layout = sidePanel || (panel ? "with-panel" : "");

  return (
    <div className={`thread ${layout}`}>
      <div className="thread-main">
        <div className="thread-head">
          <Link href="/chat" className="back" aria-label="Back">
            <ArrowLeft size={17} />
          </Link>
          <div className="t">{chat.title}</div>
          {chat.vault_id && (
            <Link href={`/vault/${chat.vault_id}`} className="chip chip-sm">
              <Archive size={12} /> {chat.vault_name}
            </Link>
          )}
          {shared && (
            <span className="pill blue" title="Everyone in the firm who can see this Vault can read this thread">
              <Users size={12} /> Shared
            </span>
          )}
          {readOnly && chat.owner_name && <span className="muted small">by {chat.owner_name}</span>}
          <span className="spacer" />
          {chat.matter_id && <AddToSpace matterId={chat.matter_id} kind="chat" id={chat.id} />}
          <button className="btn secondary sm" onClick={() => copy("link", window.location.href)}>
            {copied === "link" ? <Check size={14} /> : <Link2 size={14} />} {copied === "link" ? "Copied" : "Copy link"}
          </button>
          {!readOnly && (
            <div className="rel">
              <button className="icon-btn" onClick={() => setMenu((x) => !x)} aria-label="More">
                <MoreHorizontal size={17} />
              </button>
              {menu && (
                <div className="menu menu-right">
                  <button className="menu-item" onClick={toggleShare}>
                    <Share2 size={15} /> {shared ? "Stop sharing" : "Share with firm"}
                  </button>
                  <button className="menu-item danger" onClick={remove}>
                    <Trash2 size={15} /> Delete thread
                  </button>
                </div>
              )}
            </div>
          )}
          <button
            className={`icon-btn ${panel && !doc && !draft ? "on" : ""}`}
            onClick={() => {
              setDoc(null);
              setDraft(null);
              setPanel((x) => !x);
            }}
            aria-label="Toggle details panel"
            title="Details"
          >
            <PanelRight size={17} />
          </button>
        </div>

        <div className="thread-scroll">
          <div className="thread-inner">
            {messages.map((m) =>
              m.role === "user" ? (
                <Fragment key={m.id}>
                  <div className="msg-user">
                    <div className="bubble">{m.content}</div>
                    <div className="msg-tools">
                      <SavePromptButton text={m.content} />
                    </div>
                  </div>
                  {plans
                    .filter((p) => p.message_id === m.id)
                    .map((p) => (
                      <PlanCard key={p.id} plan={p} canEdit={!readOnly} vaultId={chat.vault_id} onChange={updatePlan} />
                    ))}
                </Fragment>
              ) : (
                <div className="msg-ai" key={m.id}>
                  {m.steps.length > 0 && <StepList steps={m.steps} />}
                  <Markdown text={m.content} cite={cite(m)} />
                  <div className="tools">
                    <button className="icon-btn" onClick={() => copy(m.id, m.content)} aria-label="Copy answer" title="Copy">
                      {copied === m.id ? <Check size={15} /> : <Copy size={15} />}
                    </button>
                    <button className="btn ghost sm" onClick={() => openDraft(m)} title="Open as a document">
                      <PenLine size={14} /> {m.mode === "draft" ? "Open draft" : "Open as document"}
                    </button>
                    {chat.matter_id && m.mode === "draft" && !readOnly && <AddToSpace matterId={chat.matter_id} kind="draft" id={m.id} small />}
                    {allowed.caselaw && m.mode === "draft" && <CitationCheck text={m.content} small />}
                    <TranslateText text={m.content} small />
                  </div>
                </div>
              ),
            )}
            {pending && (
              <>
                <div className="msg-user">
                  <div className="bubble">{pending.question}</div>
                </div>
                <div className="msg-ai">
                  <div className="steps">
                    {pending.steps.map((s, i) => (
                      <div key={i} className={`step-line ${s.done ? "done" : ""}`}>
                        {s.done ? <CircleCheck size={14} /> : <span className="spin" />} {s.text}
                        {s.detail && <span className="step-detail">{s.detail}</span>}
                      </div>
                    ))}
                    {!pending.text && (
                      <div className="step-line">
                        <span className="spin" /> {pending.steps.length ? "Working" : "Thinking"}
                      </div>
                    )}
                  </div>
                  {pending.text && (
                    <div className="caret">
                      <Markdown text={pending.text} />
                    </div>
                  )}
                </div>
              </>
            )}
            {error && <div className="alert error">{error}</div>}
            <div ref={bottom} />
          </div>
        </div>

        {!readOnly && (
          <div className="thread-composer">
            <div className="assist-col">
              <Composer
                onSend={(t, o) => send(t, o.mode, o.sources, o.speed, o.plan)}
                canPlan
                busy={!!pending}
                onStop={() => abort.current?.abort()}
                fixedVault={chat.vault_id ? { id: chat.vault_id, name: chat.vault_name ?? "Vault" } : null}
                placeholder="Ask a follow-up..."
                allowed={allowed}
                initialSources={chat.sources}
              />
              <div className="disclaimer">{demo ? "Demo mode: answers are built without AI." : "Whitlock can make mistakes. Check the cited sources."}</div>
            </div>
          </div>
        )}
      </div>

      {doc && <DocPanel target={doc} onClose={() => setDoc(null)} />}
      {draft && <DraftPanel draft={draft} vaultId={canSave ? chat.vault_id : null} onClose={() => setDraft(null)} />}
      {!doc && !draft && panel && (
        <aside className="rpanel">
          {plans.length > 0 && <TaskNotes plan={plans[plans.length - 1]} usage={usage} />}
          <div className="rp-sec">
            <div className="rp-head">
              Progress
              {liveSteps.length > 0 && (
                <span className="count">
                  {liveSteps.filter((s) => s.done).length} of {liveSteps.length} steps
                </span>
              )}
            </div>
            {!liveSteps.length ? (
              <div className="muted small">Steps show here while Whitlock works.</div>
            ) : (
              liveSteps.map((s, i) => (
                <div key={i} className={`progress-item ${s.done ? "done" : ""}`}>
                  {s.done ? <CircleCheck size={15} /> : <span className="spin rp-ic" />}
                  <span>
                    {s.text}
                    {s.detail && <div className="meta">{s.detail}</div>}
                  </span>
                </div>
              ))
            )}
          </div>
          <div className="rp-sec">
            <div className="rp-head">
              Sources <span className="count">{allSources.length}</span>
            </div>
            {!allSources.length && <div className="muted small">{chat.vault_id ? "Cited files show here." : "Add a Vault or turn on an outside source to get cited sources."}</div>}
            {allSources.map((s) => (
              <div key={s.url ?? s.documentId} className="rp-row">
                <SourceRow source={s} onOpen={() => openSource(s)} />
                {s.kind === "filing" && s.url && saveVaults.length > 0 && (
                  <SaveFiling url={s.url} title={s.filename} vaults={saveVaults} defaultVault={canSave ? chat.vault_id : null} />
                )}
              </div>
            ))}
          </div>
          <div className="rp-sec" style={{ borderBottom: 0 }}>
            <div className="rp-head">Properties</div>
            <div className="prop">
              <span className="k">Vault</span>
              <span>{chat.vault_id ? <Link href={`/vault/${chat.vault_id}`}>{chat.vault_name}</Link> : <span className="muted">None</span>}</span>
            </div>
            <div className="prop">
              <span className="k">Also searches</span>
              <span>{sourceLabel(chat.sources, allowed)}</span>
            </div>
            <div className="prop">
              <span className="k">Sharing</span>
              <span>{shared ? "Shared with firm" : "Only you"}</span>
            </div>
            <div className="prop">
              <span className="k">Model</span>
              <span>{demo ? "Demo (no AI key)" : "Whitlock AI"}</span>
            </div>
            <div className="prop">
              <span className="k">Created</span>
              <span>{new Date(chat.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}

type StreamEvent =
  | { type: "status"; text: string }
  | { type: "files"; files: { documentId: string; filename: string }[] }
  | { type: "step"; step: AgentStep }
  | { type: "delta"; text: string }
  | { type: "retract" }
  | { type: "done"; content: string; sources: Source[]; steps: AgentStep[] }
  | { type: "error"; error: string };

/** Read a body of newline-separated JSON, calling onLine for each full line. */
async function readLines(body: ReadableStream<Uint8Array>, onLine: (line: string) => void): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const pump = async (buf: string): Promise<void> => {
    const { value, done } = await reader.read();
    if (done) return;
    const lines = (buf + decoder.decode(value, { stream: true })).split("\n");
    const rest = lines.pop() ?? "";
    lines.map((l) => l.trim()).filter(Boolean).forEach(onLine);
    return pump(rest);
  };
  return pump("");
}

function parseFirst(raw: string): FirstMessage | null {
  try {
    return JSON.parse(raw) as FirstMessage;
  } catch {
    return null;
  }
}

function sourceLabel(on: OutsideSources, allowed: OutsideSources): string {
  const names = OUTSIDE.filter((k) => on[k] && allowed[k]).map((k) => OUTSIDE_NAMES[k].chip);
  return names.length ? names.join(", ") : "Nothing else";
}

// A Markdown heading line. In "# Mutual NDA\n..." it captures "Mutual NDA"; rejects "Text # not a heading".
// Test: https://regex101.com/?flavor=javascript&flags=m&regex=%5E%23%7B1%2C3%7D%5Cs%2B%28.%2B%29%24&testString=%23%20Mutual%20NDA%0AText%20%23%20not%20a%20heading
const HEADING_RE = /^#{1,3}\s+(.+)$/m;

function draftTitle(markdown: string, fallback: string): string {
  return (markdown.match(HEADING_RE)?.[1] ?? fallback).trim().slice(0, DRAFT_TITLE_CHARS);
}

function StepList({ steps }: { steps: AgentStep[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="steps-done">
      <button className="steps-toggle" onClick={() => setOpen((x) => !x)} aria-expanded={open}>
        <ChevronRight size={14} className={open ? "rot" : ""} /> Worked through {steps.length} {steps.length === 1 ? "step" : "steps"}
      </button>
      {open && (
        <div className="steps">
          {steps.map((s, i) => {
            const Icon = STEP_ICONS[s.kind] ?? CircleCheck;
            return (
              <div key={i} className="step-line done">
                <Icon size={14} /> {s.text}
                {s.detail && <span className="step-detail">{s.detail}</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SourceRow({ source: s, onOpen }: { source: Source; onOpen: () => void }) {
  if (s.url) {
    const Icon = STEP_ICONS[s.kind ?? "web"] ?? Globe;
    return (
      <button className="rp-file" onClick={onOpen}>
        <Icon size={16} className="rp-ic" />
        <span style={{ minWidth: 0 }}>
          <div className="ellipsis">{s.filename}</div>
          <div className="meta ellipsis">
            {hostOf(s.url)} <ExternalLink size={11} />
          </div>
        </span>
      </button>
    );
  }
  return (
    <button className="rp-file" onClick={onOpen}>
      <FileText size={16} className="rp-ic" />
      <span style={{ minWidth: 0 }}>
        <div className="ellipsis">{s.filename}</div>
        <div className="meta">Cited · page {s.page}</div>
      </span>
    </button>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
