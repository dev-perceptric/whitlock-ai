"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Archive, ArrowLeft, Check, CircleCheck, Copy, FileText, Link2, MoreHorizontal, PanelRight, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { Markdown } from "./Markdown";
import { Composer, type Mode } from "./Composer";
import { DocPanel, type DocTarget } from "./DocPanel";

type Source = { n: number; documentId: string; vaultId: string; filename: string; page: number; text: string };
type Message = { id: string; role: "user" | "assistant"; content: string; sources: Source[] };
type Step = { text: string; done: boolean };
type Pending = { question: string; steps: Step[]; files: { documentId: string; filename: string }[]; text: string };

type Props = {
  chat: { id: string; title: string; vault_id: string | null; vault_name: string | null; created_at: string };
  messages: Message[];
  demo: boolean;
};

export function ThreadView({ chat, messages: initial, demo }: Props) {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>(initial);
  const [pending, setPending] = useState<Pending | null>(null);
  const [lastSteps, setLastSteps] = useState<Step[]>([]);
  const [lastFiles, setLastFiles] = useState<{ documentId: string; filename: string }[]>([]);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState(!!chat.vault_id);
  const [doc, setDoc] = useState<DocTarget | null>(null);
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState("");
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length, pending?.text, pending?.steps.length]);

  // A new thread: the home page left the first message in sessionStorage.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const key = `wl-first-${chat.id}`;
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (raw && initial.length === 0) {
      try {
        const first = JSON.parse(raw) as { message: string; mode: Mode };
        send(first.message, first.mode);
      } catch {
        // Ignore a bad value.
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(question: string, mode: Mode) {
    if (pending) return;
    setError("");
    const p: Pending = { question, steps: [], files: [], text: "" };
    setPending(p);
    const update = (fn: (p: Pending) => Pending) => setPending((cur) => (cur ? fn(cur) : cur));
    const ctrl = new AbortController();
    abort.current = ctrl;
    let finished = false;
    try {
      const res = await fetch(`/api/chats/${chat.id}/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question, mode }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        throw new Error((data as { error?: string } | null)?.error ?? `Request failed (${res.status}).`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let text = "";
      let steps: Step[] = [];
      let files: { documentId: string; filename: string }[] = [];
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.type === "status") {
            steps = [...steps.map((s) => ({ ...s, done: true })), { text: ev.text, done: false }];
            update((c) => ({ ...c, steps }));
          } else if (ev.type === "files") {
            files = ev.files;
            steps = [...steps.map((s) => ({ ...s, done: true })), { text: `Read ${files.length} ${files.length === 1 ? "file" : "files"}`, done: true }];
            update((c) => ({ ...c, files, steps }));
          } else if (ev.type === "delta") {
            text += ev.text;
            update((c) => ({ ...c, text }));
          } else if (ev.type === "done") {
            finished = true;
            steps = steps.map((s) => ({ ...s, done: true }));
            setLastSteps(steps);
            setLastFiles(files);
            setMessages((m) => [
              ...m,
              { id: `u-${Date.now()}`, role: "user", content: question, sources: [] },
              { id: `a-${Date.now()}`, role: "assistant", content: text, sources: ev.sources },
            ]);
          } else if (ev.type === "error") {
            throw new Error(ev.error);
          }
        }
      }
      if (!finished) throw new Error("The answer stopped early. Please try again.");
    } catch (err) {
      const stopped = (err as Error).name === "AbortError";
      setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "user", content: question, sources: [] }]);
      setError(stopped ? "Stopped. The answer may still be saved; reload to see it." : (err as Error).message);
    } finally {
      abort.current = null;
      setPending(null);
      router.refresh();
    }
  }

  function openSource(s: Source) {
    setDoc({ documentId: s.documentId, vaultId: s.vaultId, filename: s.filename, page: s.page, quote: s.text.slice(0, 400) });
  }

  function cite(m: Message) {
    return (n: number, key: string) => {
      const s = m.sources.find((x) => x.n === n);
      return s ? (
        <button key={key} className="cite" onClick={() => openSource(s)} title={`${s.filename}, page ${s.page}`}>
          {n}
        </button>
      ) : (
        <span key={key} className="cite">
          {n}
        </span>
      );
    };
  }

  async function copy(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(""), 1500);
  }

  async function remove() {
    if (!window.confirm("Delete this thread?")) return;
    await api(`/api/chats/${chat.id}`, { method: "DELETE" });
    router.push("/chat");
    router.refresh();
  }

  // Every cited file in the thread, once.
  const allSources = new Map<string, Source>();
  for (const m of messages) for (const s of m.sources) if (!allSources.has(s.documentId)) allSources.set(s.documentId, s);

  const layout = doc ? "with-doc" : panel ? "with-panel" : "";

  return (
    <div className={`thread ${layout}`}>
      <div className="thread-main">
        <div className="thread-head">
          <Link href="/chat" className="back" aria-label="Back">
            <ArrowLeft size={17} />
          </Link>
          <div className="t">{chat.title}</div>
          {chat.vault_id && (
            <Link href={`/vault/${chat.vault_id}`} className="chip" style={{ height: 24, fontSize: 12 }}>
              <Archive size={12} /> {chat.vault_name}
            </Link>
          )}
          <span className="spacer" />
          <button className="btn secondary sm" onClick={() => copy("link", window.location.href)}>
            {copied === "link" ? <Check size={14} /> : <Link2 size={14} />} {copied === "link" ? "Copied" : "Copy link"}
          </button>
          <div className="rel">
            <button className="icon-btn" onClick={() => setMenu((x) => !x)} aria-label="More">
              <MoreHorizontal size={17} />
            </button>
            {menu && (
              <div className="menu" style={{ right: 0, top: 34 }}>
                <button className="menu-item danger" onClick={remove}>
                  <Trash2 size={15} /> Delete thread
                </button>
              </div>
            )}
          </div>
          <button className={`icon-btn ${panel && !doc ? "on" : ""}`} onClick={() => { setDoc(null); setPanel((x) => !x); }} aria-label="Toggle details panel" title="Details">
            <PanelRight size={17} />
          </button>
        </div>

        <div className="thread-scroll">
          <div className="thread-inner">
            {messages.map((m) =>
              m.role === "user" ? (
                <div className="msg-user" key={m.id}>
                  <div className="bubble">{m.content}</div>
                </div>
              ) : (
                <div className="msg-ai" key={m.id}>
                  <Markdown text={m.content} cite={cite(m)} />
                  <div className="tools">
                    <button className="icon-btn" onClick={() => copy(m.id, m.content)} aria-label="Copy answer" title="Copy">
                      {copied === m.id ? <Check size={15} /> : <Copy size={15} />}
                    </button>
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
                    {(pending.steps.length ? pending.steps : [{ text: "Thinking", done: false }]).map((s, i) => (
                      <div key={i} className={`step-line ${s.done ? "done" : ""}`}>
                        {s.done ? <CircleCheck size={14} /> : <span className="spin" />} {s.text}
                      </div>
                    ))}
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

        <div className="thread-composer">
          <div className="assist-col">
            <Composer
              onSend={(t, o) => send(t, o.mode)}
              busy={!!pending}
              onStop={() => abort.current?.abort()}
              fixedVault={chat.vault_id ? { id: chat.vault_id, name: chat.vault_name ?? "Vault" } : null}
              placeholder="Ask a follow-up..."
            />
            <div className="disclaimer">{demo ? "Demo mode: answers are built without AI." : "Whitlock can make mistakes. Check the cited sources."}</div>
          </div>
        </div>
      </div>

      {doc ? (
        <DocPanel target={doc} onClose={() => setDoc(null)} />
      ) : (
        panel && (
          <aside className="rpanel">
            <div className="rp-sec">
              <div className="rp-head">
                Progress
                {(pending?.steps.length || lastSteps.length) > 0 && (
                  <span className="count">
                    {(pending?.steps ?? lastSteps).filter((s) => s.done).length} of {(pending?.steps ?? lastSteps).length} steps
                  </span>
                )}
              </div>
              {(pending?.steps ?? lastSteps).length === 0 ? (
                <div className="muted small">Steps show here while Whitlock works.</div>
              ) : (
                (pending?.steps ?? lastSteps).map((s, i) => (
                  <div key={i} className={`progress-item ${s.done ? "done" : ""}`}>
                    {s.done ? <CircleCheck size={15} /> : <span className="spin" style={{ marginTop: 2 }} />}
                    <span>{s.text}</span>
                  </div>
                ))
              )}
            </div>
            <div className="rp-sec">
              <div className="rp-head">
                Sources <span className="count">{allSources.size}</span>
              </div>
              {allSources.size === 0 && (pending?.files ?? lastFiles).length === 0 && (
                <div className="muted small">{chat.vault_id ? "Cited files show here." : "Add a Vault to get answers with citations."}</div>
              )}
              {Array.from(allSources.values()).map((s) => (
                <button key={s.documentId} className="rp-file" onClick={() => openSource(s)}>
                  <FileText size={16} style={{ color: "var(--muted)", marginTop: 2 }} />
                  <span style={{ minWidth: 0 }}>
                    <div className="ellipsis">{s.filename}</div>
                    <div className="meta">Cited · page {s.page}</div>
                  </span>
                </button>
              ))}
            </div>
            <div className="rp-sec" style={{ borderBottom: 0 }}>
              <div className="rp-head">Properties</div>
              <div className="prop">
                <span className="k">Vault</span>
                <span>{chat.vault_id ? <Link href={`/vault/${chat.vault_id}`}>{chat.vault_name}</Link> : <span className="muted">None</span>}</span>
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
        )
      )}
    </div>
  );
}
