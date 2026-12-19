"use client";

import { useEffect, useRef, useState } from "react";
import { Archive, ArrowUp, Check, Globe, Landmark, MessageSquare, PenLine, Plus, Square, X } from "lucide-react";

export type Mode = "ask" | "draft";
export type OutsideSources = { web: boolean; edgar: boolean };
type Vault = { id: string; name: string };

const NO_SOURCES: OutsideSources = { web: false, edgar: false };
const MAX_BOX_PX = 280;

/** The message box used on the home page, in threads and in Vaults. */
export function Composer({
  onSend,
  busy = false,
  onStop,
  vaults,
  fixedVault,
  placeholder = "Ask Whitlock anything...",
  autoFocus = false,
  initialMode = "ask",
  allowed,
  initialSources = NO_SOURCES,
}: {
  onSend: (text: string, opts: { vaultId: string | null; mode: Mode; sources: OutsideSources }) => void;
  busy?: boolean;
  onStop?: () => void;
  /** Vaults the user can pick from. Leave out to hide the picker. */
  vaults?: Vault[];
  /** A Vault that is already chosen and cannot be changed (threads, Vault page). */
  fixedVault?: Vault | null;
  placeholder?: string;
  autoFocus?: boolean;
  initialMode?: Mode;
  /** Outside sources the firm allows. Leave out to hide the source picker. */
  allowed?: OutsideSources;
  initialSources?: OutsideSources;
}) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<Mode>(initialMode);
  const [vault, setVault] = useState<Vault | null>(null);
  const [menu, setMenu] = useState(false);
  const [sources, setSources] = useState<OutsideSources>(initialSources);
  const [srcMenu, setSrcMenu] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoFocus) area.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, MAX_BOX_PX) + "px";
  }, [text]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (wrap.current && !wrap.current.contains(e.target as Node)) {
        setMenu(false);
        setSrcMenu(false);
      }
    }
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, []);

  function submit() {
    const t = text.trim();
    if (!t || busy) return;
    const on = { web: !!allowed?.web && sources.web, edgar: !!allowed?.edgar && sources.edgar };
    onSend(t, { vaultId: fixedVault?.id ?? vault?.id ?? null, mode, sources: on });
    setText("");
  }

  const chosen = fixedVault ?? vault;

  return (
    <div className="composer" ref={wrap}>
      <textarea
        ref={area}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={mode === "draft" ? "Describe what you want drafted..." : placeholder}
        maxLength={20000}
        rows={2}
        aria-label="Message"
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <div className="composer-bar">
        {vaults && !fixedVault && (
          <div className="rel">
            <button type="button" className="icon-btn" aria-label="Add a Vault" title="Add a Vault" onClick={() => setMenu((m) => !m)}>
              <Plus size={18} />
            </button>
            {menu && (
              <div className="menu" style={{ bottom: 38, left: 0, width: 280, maxHeight: 320, overflowY: "auto" }}>
                <div className="menu-label">Ask about a Vault</div>
                {vaults.length === 0 && <div className="menu-label">No Vaults yet.</div>}
                {vaults.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      setVault(v);
                      setMenu(false);
                    }}
                  >
                    <Archive size={15} />
                    <span className="ellipsis">{v.name}</span>
                    {vault?.id === v.id && <Check size={15} className="check" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {chosen && (
          <span className="chip" title="Answers will cite files in this Vault">
            <Archive size={13} />
            <span className="ellipsis" style={{ maxWidth: 220 }}>
              {chosen.name}
            </span>
            {!fixedVault && (
              <button type="button" aria-label="Remove Vault" onClick={() => setVault(null)}>
                <X size={13} />
              </button>
            )}
          </span>
        )}
        {allowed && (allowed.web || allowed.edgar) && (
          <div className="rel">
            <button
              type="button"
              className={`icon-btn ${sources.web || sources.edgar ? "on" : ""}`}
              aria-label="Outside sources"
              title="Outside sources"
              onClick={() => setSrcMenu((m) => !m)}
            >
              <Globe size={17} />
            </button>
            {srcMenu && (
              <div className="menu" style={{ bottom: 38, left: 0, width: 270 }}>
                <div className="menu-label">Also search</div>
                {allowed.web && (
                  <button type="button" className="menu-item" onClick={() => setSources((x) => ({ ...x, web: !x.web }))}>
                    <Globe size={15} />
                    <span>Web search</span>
                    {sources.web && <Check size={15} className="check" />}
                  </button>
                )}
                {allowed.edgar && (
                  <button type="button" className="menu-item" onClick={() => setSources((x) => ({ ...x, edgar: !x.edgar }))}>
                    <Landmark size={15} />
                    <span>SEC filings (EDGAR)</span>
                    {sources.edgar && <Check size={15} className="check" />}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {allowed?.web && sources.web && (
          <span className="chip">
            <Globe size={13} /> Web
            <button type="button" aria-label="Turn off web search" onClick={() => setSources((x) => ({ ...x, web: false }))}>
              <X size={13} />
            </button>
          </span>
        )}
        {allowed?.edgar && sources.edgar && (
          <span className="chip">
            <Landmark size={13} /> SEC filings
            <button type="button" aria-label="Turn off SEC filings" onClick={() => setSources((x) => ({ ...x, edgar: false }))}>
              <X size={13} />
            </button>
          </span>
        )}
        <span className="spacer" />
        <div className="seg" role="tablist" aria-label="Mode">
          <button type="button" className={mode === "ask" ? "on" : ""} onClick={() => setMode("ask")} role="tab" aria-selected={mode === "ask"}>
            <MessageSquare size={13} /> Ask
          </button>
          <button type="button" className={mode === "draft" ? "on" : ""} onClick={() => setMode("draft")} role="tab" aria-selected={mode === "draft"}>
            <PenLine size={13} /> Draft
          </button>
        </div>
        {busy && onStop ? (
          <button type="button" className="send" onClick={onStop} aria-label="Stop">
            <Square size={13} fill="currentColor" />
          </button>
        ) : (
          <button type="button" className="send" onClick={submit} disabled={busy || !text.trim()} aria-label="Send">
            <ArrowUp size={17} />
          </button>
        )}
      </div>
    </div>
  );
}
