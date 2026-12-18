"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { Markdown } from "./Markdown";

type Source = { n: number; documentId: string; vaultId: string; filename: string; page: number; text: string };
type Message = { id: string; role: "user" | "assistant"; content: string; sources: Source[] };

function sourceHref(s: Source) {
  return `/vault/${s.vaultId}/documents/${s.documentId}?page=${s.page}&q=${encodeURIComponent(s.text.slice(0, 300))}#page-${s.page}`;
}

export function ChatView({ chatId, messages, initialError }: { chatId: string; messages: Message[]; initialError?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState(initialError ?? "");
  const [draft, setDraft] = useState("");
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length, pending]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || pending) return;
    setPending(text);
    setDraft("");
    setError("");
    try {
      await api(`/api/chats/${chatId}/messages`, { body: { message: text } });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      router.refresh();
      setPending(null);
    }
  }

  return (
    <>
      <div className="chat-scroll">
        <div className="chat-inner">
          {messages.map((m) => (
            <div key={m.id} className={`msg ${m.role}`}>
              <div className="who">{m.role === "user" ? "You" : "Whitlock"}</div>
              {m.role === "user" ? (
                <div className="bubble">{m.content}</div>
              ) : (
                <div className="body">
                  <Markdown
                    text={m.content}
                    cite={(n, key) => {
                      const s = m.sources.find((x) => x.n === n);
                      return s ? (
                        <Link key={key} className="cite" href={sourceHref(s)} title={`${s.filename}, page ${s.page}`}>
                          {n}
                        </Link>
                      ) : (
                        <span key={key} className="cite">
                          {n}
                        </span>
                      );
                    }}
                  />
                  {m.sources.length > 0 && (
                    <div className="sources">
                      {m.sources.map((s) => (
                        <Link key={s.n} href={sourceHref(s)} className="source" style={{ color: "inherit", textDecoration: "none" }}>
                          <div className="meta">
                            <span className="cite">{s.n}</span> {s.filename} · page {s.page}
                          </div>
                          <div>{s.text.length > 240 ? s.text.slice(0, 240) + "..." : s.text}</div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
          {pending && (
            <>
              <div className="msg user">
                <div className="who">You</div>
                <div className="bubble">{pending}</div>
              </div>
              <div className="msg assistant">
                <div className="who">Whitlock</div>
                <div className="thinking">Reading and thinking...</div>
              </div>
            </>
          )}
          {error && <div className="alert error">{error}</div>}
          <div ref={bottom} />
        </div>
      </div>
      <div className="composer">
        <form className="composer-inner" onSubmit={send}>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask a follow-up..."
            maxLength={20000}
            aria-label="Message"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <div className="row" style={{ marginTop: 8 }}>
            <span className="muted small">Enter to send · Shift + Enter for a new line · Check answers before relying on them.</span>
            <span className="spacer" />
            <button className="btn" type="submit" disabled={!!pending || !draft.trim()}>
              {pending ? "Thinking..." : "Send"}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
