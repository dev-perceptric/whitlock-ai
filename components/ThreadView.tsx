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
  RotateCcw,
  TriangleAlert,
  Share2,
  Trash2,
  Users, Plug, BookMarked, BookCheck } from "lucide-react";
import { api, plainError } from "@/lib/client";
import { Markdown } from "./Markdown";
import { AskAbout } from "./AskAbout";
import { WorkCards } from "./WorkCards";
import { QuotedPart } from "./ChatFiles";
import { FileIcon } from "./FileIcon";
import { Composer, SOURCE_ICONS, type Mode, type OutsideSources } from "./Composer";
import { OUTSIDE, OUTSIDE_NAMES } from "@/lib/sources";
import { TranslateText } from "./Translate";
import { placeName } from "@/lib/sections";
import { mayLeave } from "@/lib/unsaved";
import { DocPanel, type DocTarget } from "./DocPanel";
import { SavePromptButton } from "./PromptDialog";
import { SaveFiling } from "./SaveFiling";
import { AddToSpace } from "./Spaces";
import { DraftPanel } from "./DraftPanel";
import { CitationCheck } from "./CitationCheck";
import { PlanCard, planActive, TaskNotes, type PlanData, type UsageNow } from "./PlanCard";
import type { Speed } from "./Composer";
import { copyText, MAX_QUOTE_CHARS, type AnswerNotes, type ChatFile } from "@/lib/chat-answer";
import { confirmBox, noticeBox } from "./Confirm";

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
  section?: string;
  quote?: string;
};
export type AgentStep = { kind: string; text: string; detail?: string };
export type Message = { id: string; role: "user" | "assistant"; content: string; edited?: string | null; sources: Source[]; steps: AgentStep[]; notes?: AnswerNotes; mode: Mode };
type LiveStep = { text: string; detail?: string; done: boolean };
type Pending = { question: string; about: About; steps: LiveStep[]; text: string };
type FirstMessage = { message: string; mode: Mode; sources?: OutsideSources; speed?: Speed; plan?: boolean; files?: ChatFile[] };
/** What a question brings along: files, and the part of an answer it is about. */
type About = { files?: ChatFile[]; quote?: string };
const POLL_MS = 2500;
type Retry = { question: string; mode: Mode; sources?: OutsideSources; speed?: Speed; about?: About; plan?: boolean };
/** A question whose connection dropped, and the messages that were on the page before it. */
type Lost = { retry: Retry; before: Set<string> };
/** An error the server explained, as opposed to a lost connection. */
class ServerError extends Error {}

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
  /** An answer is being written right now, for example after a page refresh. */
  running?: boolean;
  /** Can this user save files to the chat's Vault? */
  canSave?: boolean;
  /** Vaults the user can add files to, for saving SEC filings. */
  saveVaults?: { id: string; name: string }[];
  /** Plans in this thread, oldest first. */
  plans?: PlanData[];
};

const QUOTE_CHARS = 400;
const COPIED_MS = 1500;

const STEP_ICONS: Record<string, typeof Globe> = { web: Globe, filing: Landmark, case: SOURCE_ICONS.caselaw, eulaw: SOURCE_ICONS.eulaw, statute: SOURCE_ICONS.statutes, app: Plug, clause: BookMarked, playbook: BookCheck, edits: PenLine };

export function ThreadView({ chat, messages: initial, demo, allowed, readOnly = false, running = false, canSave = false, saveVaults = [], plans: initialPlans = [] }: Props) {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>(initial);
  const [plans, setPlans] = useState<PlanData[]>(initialPlans);
  const [usage, setUsage] = useState<UsageNow | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [lastSteps, setLastSteps] = useState<LiveStep[]>([]);
  const [error, setError] = useState("");
  const [title, setTitle] = useState(chat.title);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [catchingUp, setCatchingUp] = useState(running);
  const [stopping, setStopping] = useState(false);
  const [retry, setRetry] = useState<Retry | null>(null);
  const [panel, setPanel] = useState(!!chat.vault_id || initialPlans.some((p) => planActive(p.status)));
  const [doc, setDoc] = useState<DocTarget | null>(null);
  const [steps, setSteps] = useState<{ list: Source[]; at: number } | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [quote, setQuote] = useState("");
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState("");
  const [shared, setShared] = useState(chat.shared);
  const abort = useRef<AbortController | null>(null);
  const lost = useRef<Lost | null>(null);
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

  // The page was refreshed, or the connection dropped, while an answer was being written: wait for it, then show it.
  useEffect(() => {
    if (!catchingUp) return;
    const t = setInterval(async () => {
      try {
        const r = await api<{ running: boolean; messages: Message[] }>(`/api/chats/${chat.id}`);
        if (r.running) return;
        const was = lost.current;
        lost.current = null;
        // When the question is not in the thread, it never reached the server. It stays on the page and can be sent again.
        if (was && !r.messages.some((m) => m.role === "user" && m.content === was.retry.question && !was.before.has(m.id))) {
          setError("The connection was lost before your question was sent.");
          setRetry(was.retry);
        } else {
          setError("");
          setMessages(r.messages);
        }
        setCatchingUp(false);
      } catch {
        // Try again on the next tick.
      }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [catchingUp, chat.id]);

  async function stop() {
    setStopping(true);
    // The server saves what is written so far and ends the stream. Without it, stop listening at least.
    await api(`/api/chats/${chat.id}/stream`, { method: "DELETE" }).catch(() => abort.current?.abort());
  }

  async function rename(e: React.FormEvent) {
    e.preventDefault();
    if (renaming === null) return;
    try {
      const r = await api<{ title: string }>(`/api/chats/${chat.id}`, { method: "PATCH", body: { title: renaming } });
      setTitle(r.title);
      setRenaming(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function updatePlan(p: PlanData) {
    setPlans((all) => all.map((x) => (x.id === p.id ? p : x)));
    if (planActive(p.status)) setPanel(true);
  }

  async function startPlan(question: string, mode: Mode, sources: OutsideSources | undefined, speed: Speed, about: About) {
    setError("");
    setRetry(null);
    setStopping(false);
    const last = messages.at(-1);
    const again = last?.role === "user" && last.content === question;
    setPending({ question, about, steps: [{ text: "Writing a plan", done: false }], text: "" });
    try {
      const r = await api<{ plan: PlanData }>(`/api/chats/${chat.id}/plans`, { body: { message: question, mode, sources, speed, ...aboutBody(about) } });
      setMessages((m) => [...(again ? m.slice(0, -1) : m), { id: r.plan.message_id ?? `u-${Date.now()}`, role: "user", content: question, sources: [], steps: [], notes: about, mode }]);
      setPlans((all) => [...all, r.plan]);
    } catch (err) {
      if (!again) setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "user", content: question, sources: [], steps: [], notes: about, mode }]);
      setError((err as Error).message);
      setRetry({ question, mode, sources, speed, about, plan: true });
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
    if (first) send(first.message, first.mode, first.sources, first.speed, first.plan, { files: first.files });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(question: string, mode: Mode, sources?: OutsideSources, speed: Speed = "standard", plan = false, about: About = {}) {
    if (pending || catchingUp) return;
    if (plan) return startPlan(question, mode, sources, speed, about);
    setError("");
    setRetry(null);
    setStopping(false);
    // Asking again after a failed answer: the question is already on the page.
    const last = messages.at(-1);
    const again = last?.role === "user" && last.content === question;
    const asked: Message[] = again ? [] : [{ id: `u-${Date.now()}`, role: "user", content: question, sources: [], steps: [], notes: about, mode }];
    setPending({ question, about, steps: [], text: "" });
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
        abort.current = null;
        setLastSteps(state.steps.map((s) => ({ ...s, done: true })));
        setMessages((m) => [
          ...m,
          ...asked,
          { id: ev.id, role: "assistant", content: ev.content, sources: ev.sources, steps: ev.steps, notes: ev.notes, mode },
        ]);
        setPending(null);
      }
      if (ev.type === "title") setTitle(ev.title);
      if (ev.type === "error") throw new ServerError(ev.error);
    };
    try {
      const res = await fetch(`/api/chats/${chat.id}/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question, mode, sources, speed, ...aboutBody(about) }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new ServerError(data?.error ?? plainError(res.status));
      }
      await readLines(res.body, (line) => handle(JSON.parse(line) as StreamEvent));
      if (!state.finished) throw new Error("The answer stopped early. Please try again.");
    } catch (err) {
      const stopped = (err as Error).name === "AbortError";
      const retryThis = { question, mode, sources, speed, about };
      if (!state.finished) {
        setMessages((m) => [...m, ...asked]);
        if (stopped || err instanceof ServerError) {
          setError(stopped ? "Stopped." : (err as Error).message);
          setRetry(retryThis);
        } else {
          // The server goes on without us, so look for the answer there before offering to ask again.
          lost.current = { retry: retryThis, before: new Set((again ? messages.slice(0, -1) : messages).map((m) => m.id)) };
          setError("The connection was lost. Whitlock is checking for your answer.");
          setCatchingUp(true);
        }
      }
    } finally {
      // A follow-up may already be on the page while this request was waiting for the thread's title.
      if (abort.current === ctrl) {
        abort.current = null;
        setPending(null);
      }
      router.refresh();
    }
  }

  async function openSource(s: Source, among: Source[] = []) {
    if (s.url) {
      window.open(s.url, "_blank", "noopener,noreferrer");
      return;
    }
    // Another passage of the file that is open keeps any edits. Another file would lose them.
    if (s.documentId !== doc?.documentId && !(await mayLeave())) return;
    setDraft(null);
    // The previous and next buttons move through this answer's own files.
    const list = among.filter((x) => !x.url);
    setSteps(list.length > 1 ? { list, at: list.indexOf(s) } : null);
    setDoc({ documentId: s.documentId, vaultId: s.vaultId, filename: s.filename, page: s.page, section: s.section, quote: s.quote ?? (s.whole ? "" : s.text.slice(0, QUOTE_CHARS)) });
  }

  async function openFile(f: ChatFile, find = "") {
    if (f.id !== doc?.documentId && !(await mayLeave())) return;
    setDraft(null);
    setSteps(null);
    setDoc({ documentId: f.id, vaultId: f.vaultId, filename: f.name, page: null, quote: find });
  }

  function cite(m: Message) {
    return (n: number, key: string) => {
      const s = m.sources.find((x) => x.n === n);
      if (!s) return null;
      const where = s.url ? s.url : [s.filename, placeName(s)].filter(Boolean).join(", ");
      return (
        <button key={key} className={`cite ${s.url ? "web" : ""}`} onClick={() => openSource(s, m.sources)} title={where}>
          {n}
        </button>
      );
    };
  }

  /** Copy text. With `html`, a paste into Word or an email keeps its headings, lists and tables. */
  async function copy(id: string, text: string, html = "") {
    // The browser can refuse clipboard access; copying is a nice-to-have.
    try {
      if (html && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]);
      } else await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    setCopied(id);
    setTimeout(() => setCopied(""), COPIED_MS);
  }

  async function remove() {
    if (!(await confirmBox("Delete this thread?", "Delete"))) return;
    try {
      await api(`/api/chats/${chat.id}`, { method: "DELETE" });
    } catch (err) {
      await noticeBox((err as Error).message);
      return;
    }
    router.push("/chat");
    router.refresh();
  }

  async function toggleShare() {
    const next = !shared;
    setMenu(false);
    try {
      await api(`/api/chats/${chat.id}`, { method: "PATCH", body: { shared: next } });
    } catch (err) {
      await noticeBox((err as Error).message);
      return;
    }
    setShared(next);
    if (next) await copy("link", window.location.href);
  }

  function openDraft(m: Message) {
    setDoc(null);
    setDraft(m.id);
  }

  /** Keep the person's version on the page and on the server. The answer in the thread stays as it was. */
  async function saveEdit(id: string, edited: string | null) {
    setMessages((all) => all.map((m) => (m.id === id ? { ...m, edited } : m)));
    await api(`/api/chats/${chat.id}/messages/${id}`, { method: "PATCH", body: { edited } });
  }

  const drafted = messages.find((m) => m.id === draft);
  // Every cited source in the thread, once per file or link.
  const allSources = Array.from(
    new Map(messages.flatMap((m) => m.sources).map((s) => [s.url ?? s.documentId, s])).values(),
  );
  const lastMessage = messages.at(-1);
  const unanswered = lastMessage?.role === "user" && !plans.some((p) => p.message_id === lastMessage.id) ? lastMessage : null;
  const canRetry: Retry | null = readOnly || pending || catchingUp ? null : (retry ?? (unanswered && { question: unanswered.content, mode: unanswered.mode, about: unanswered.notes }));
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
          {renaming === null ? (
            <div className="t">{title}</div>
          ) : (
            <form className="row rename" onSubmit={rename}>
              <input autoFocus aria-label="Thread name" value={renaming} maxLength={80} onChange={(e) => setRenaming(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setRenaming(null)} data-testid="rename-input" />
              <button className="btn sm">Save</button>
              <button type="button" className="btn secondary sm" onClick={() => setRenaming(null)}>
                Cancel
              </button>
            </form>
          )}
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
                  <button
                    className="menu-item"
                    onClick={() => {
                      setRenaming(title);
                      setMenu(false);
                    }}
                  >
                    <PenLine size={15} /> Rename
                  </button>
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
                    <QuestionAbout about={m.notes ?? {}} onOpen={(f) => openFile(f)} />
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
                  <div id={`answer-${m.id}`}>
                    <Markdown text={m.content} cite={cite(m)} known={new Set(m.sources.map((s) => s.n))} />
                  </div>
                  {typeof m.edited === "string" && (
                    // The person's version, kept out of sight so that Copy can take it with its headings and tables.
                    <div id={`edited-${m.id}`} hidden>
                      <Markdown text={m.edited} cite={cite(m)} known={new Set(m.sources.map((s) => s.n))} />
                    </div>
                  )}
                  {!!m.notes?.cards?.length && <WorkCards cards={m.notes.cards} readOnly={readOnly} onOpen={openFile} />}
                  {m.notes?.stopped && <div className="muted small">{m.content ? "You stopped this answer, so it may be incomplete." : "You stopped this answer before it began."}</div>}
                  {m.notes?.memory && <div className="muted small">{m.notes.memory}</div>}
                  {!!m.notes?.badQuotes?.length && <BadQuotes quotes={m.notes.badQuotes} />}
                  {!!m.notes?.choices?.length && !readOnly && m.id === messages.at(-1)?.id && !pending && (
                    <div className="row wrap ask-choices" data-testid="ask-choices">
                      {m.notes.choices.map((c) => (
                        <button key={c} className="btn secondary sm" onClick={() => send(c, m.mode)}>
                          {c}
                        </button>
                      ))}
                      <span className="muted small">Or type your own answer below.</span>
                    </div>
                  )}
                  <div className="tools">
                    <button className="icon-btn" onClick={() => copy(m.id, copyText(m.edited ?? m.content, m.sources), answerHtml(m))} aria-label="Copy answer with its sources" title="Copy with sources">
                      {copied === m.id ? <Check size={15} /> : <Copy size={15} />}
                    </button>
                    <button className="btn ghost sm" onClick={() => openDraft(m)} title="Open as a document">
                      <PenLine size={14} /> {openLabel(m)}
                    </button>
                    {chat.matter_id && m.mode === "draft" && !readOnly && <AddToSpace matterId={chat.matter_id} kind="draft" id={m.id} small />}
                    {allowed.caselaw && m.mode === "draft" && <CitationCheck text={m.edited ?? m.content} small />}
                    <TranslateText text={m.edited ?? m.content} small />
                  </div>
                </div>
              ),
            )}
            {catchingUp && (
              <div className="msg-ai">
                <div className="step-line">
                  <span className="spin" /> Still writing the answer
                </div>
              </div>
            )}
            {pending && (
              <>
                {!(messages.at(-1)?.role === "user" && messages.at(-1)?.content === pending.question) && (
                  <div className="msg-user">
                    <QuestionAbout about={pending.about} onOpen={(f) => openFile(f)} />
                    <div className="bubble">{pending.question}</div>
                  </div>
                )}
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
                        <span className="spin" /> {stopping ? "Stopping" : pending.steps.length ? "Working" : "Thinking"}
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
            {canRetry && (
              <div className="row">
                {!error && <span className="muted small">This question was not answered.</span>}
                <button className="btn secondary sm" onClick={() => send(canRetry.question, canRetry.mode, canRetry.sources, canRetry.speed, canRetry.plan, canRetry.about)} data-testid="retry-answer">
                  <RotateCcw size={14} /> Try again
                </button>
              </div>
            )}
            <div ref={bottom} />
          </div>
        </div>

        {!readOnly && (
          <div className="thread-composer">
            <div className="assist-col">
              <Composer
                onSend={(t, o) => void send(t, o.mode, o.sources, o.speed, o.plan, { files: o.files, quote: o.quote })}
                quote={quote}
                onQuoteDone={() => setQuote("")}
                canPlan
                busy={!!pending || catchingUp}
                onStop={stop}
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

      {!readOnly && <AskAbout onAsk={(t) => setQuote(t.slice(0, MAX_QUOTE_CHARS))} />}
      {doc && <DocPanel target={doc} onClose={() => setDoc(null)} steps={steps ? { at: steps.at, total: steps.list.length, go: (by) => openSource(steps.list[steps.at + by], steps.list) } : undefined} />}
      {drafted && (
        <DraftPanel
          key={drafted.id}
          original={drafted.content}
          edited={drafted.edited ?? null}
          name={chat.title}
          save={readOnly ? null : (text) => saveEdit(drafted.id, text)}
          vaultId={canSave ? chat.vault_id : null}
          sources={drafted.sources.map((s) => s.n)}
          onClose={() => setDraft(null)}
        />
      )}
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

const aboutBody = (about: About) => ({ files: about.files?.map((f) => f.id), quote: about.quote });

/** The files and the selected passage sent with a question, shown above it. */
function QuestionAbout({ about, onOpen }: { about: About; onOpen: (f: ChatFile) => void }) {
  if (!about.quote && !about.files?.length) return null;
  return (
    <div className="q-about">
      {about.quote && <QuotedPart text={about.quote} />}
      {about.files?.map((f) => (
        <button key={f.id} type="button" className="chip file-chip" onClick={() => onOpen(f)} title={`Open ${f.name}`}>
          <FileIcon name={f.name} /> <span className="ellipsis">{f.name}</span>
        </button>
      ))}
    </div>
  );
}

/** Quoted wording that is in none of the sources, so a person should check it. */
function BadQuotes({ quotes }: { quotes: string[] }) {
  return (
    <div className="alert warn" data-testid="bad-quotes">
      <TriangleAlert size={14} /> {quotes.length === 1 ? "One quote was" : `${quotes.length} quotes were`} not found word for word in the sources. Please check before you rely on {quotes.length === 1 ? "it" : "them"}.
      <ul>
        {quotes.map((q) => (
          <li key={q}>“{q}”</li>
        ))}
      </ul>
    </div>
  );
}

/** The answer as it looks on the page, with its citation buttons as plain [1] marks and its sources listed below. */
function answerHtml(m: Message): string {
  const shown = document.getElementById(typeof m.edited === "string" ? `edited-${m.id}` : `answer-${m.id}`);
  if (!shown) return "";
  const box = document.createElement("div");
  box.append(...Array.from(shown.cloneNode(true).childNodes));
  box.querySelectorAll(".cite").forEach((c) => c.replaceWith(`[${c.textContent}]`));
  const list = copyText("", m.sources).trim().split("\n").filter(Boolean);
  list.forEach((line) => {
    const p = document.createElement("p");
    p.textContent = line;
    box.append(p);
  });
  return box.innerHTML;
}

type StreamEvent =
  | { type: "status"; text: string }
  | { type: "files"; files: { documentId: string; filename: string }[] }
  | { type: "step"; step: AgentStep }
  | { type: "delta"; text: string }
  | { type: "retract" }
  | { type: "done"; id: string; content: string; sources: Source[]; steps: AgentStep[]; notes?: AnswerNotes }
  | { type: "title"; title: string }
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

function openLabel(m: Message): string {
  if (typeof m.edited === "string") return "Open your edited version";
  return m.mode === "draft" ? "Open draft" : "Open as document";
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
        <div className="meta">{["Cited", placeName(s)].filter(Boolean).join(" · ")}</div>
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
