"use client";

import { useEffect, useRef, useState } from "react";
import { Archive, ArrowUp, BookOpen, Check, Gavel, Globe, Landmark, ListChecks, MessageSquare, Paperclip, PenLine, Plus, Scale, Square, X, Zap, type LucideIcon } from "lucide-react";
import { api } from "@/lib/client";
import type { ChatFile } from "@/lib/chat-answer";
import { AttachedFiles, CHAT_ACCEPT, QuotedPart, useAttachments } from "./ChatFiles";
import { NO_SOURCES, OUTSIDE, OUTSIDE_NAMES, type OutsideKey, type OutsideSources } from "@/lib/sources";

export type Mode = "ask" | "draft";
export type Speed = "fast" | "standard";
export type SendOptions = { vaultId: string | null; mode: Mode; sources: OutsideSources; speed: Speed; plan: boolean; files: ChatFile[]; quote?: string };
export type { OutsideSources };
type Vault = { id: string; name: string };

type Prompt = { id: string; title: string; prompt: string };

export const SOURCE_ICONS: Record<OutsideKey, LucideIcon> = { web: Globe, edgar: Landmark, caselaw: Gavel, eulaw: Scale, statutes: BookOpen };
const offLabel = (k: OutsideKey) => `Turn off ${k === "web" ? "web search" : OUTSIDE_NAMES[k].chip}`;
const MAX_BOX_PX = 280;
const MAX_PICKS = 8;
const SLASH = "/";

/** Saved prompts that match what was typed after "/". */
function matchPrompts(prompts: Prompt[] | null, typed: string | null): Prompt[] {
  if (typed === null || !prompts) return [];
  const q = typed.toLowerCase();
  return prompts.filter((p) => p.title.toLowerCase().includes(q) || p.prompt.toLowerCase().includes(q)).slice(0, MAX_PICKS);
}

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
  initialText = "",
  canPlan = false,
  quote = "",
  onQuoteDone,
}: {
  /** False means that nothing was sent, so the text and files stay in the box. */
  onSend: (text: string, opts: SendOptions) => void | Promise<boolean>;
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
  /** Text to start with, such as a prompt picked in the Library. */
  initialText?: string;
  /** Show "Plan first", for big tasks that run as a plan. */
  canPlan?: boolean;
  /** Part of an answer the next question is about. */
  quote?: string;
  onQuoteDone?: () => void;
}) {
  const [text, setText] = useState(initialText);
  const [prompts, setPrompts] = useState<Prompt[] | null>(null);
  const [pick, setPick] = useState(0);
  const [pickerOff, setPickerOff] = useState(false);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [vault, setVault] = useState<Vault | null>(null);
  const [menu, setMenu] = useState(false);
  const [sources, setSources] = useState<OutsideSources>(initialSources);
  const [srcMenu, setSrcMenu] = useState(false);
  const [speed, setSpeed] = useState<Speed>("standard");
  const [plan, setPlan] = useState(false);
  const [over, setOver] = useState(false);
  const files = useAttachments(fixedVault?.id ?? vault?.id ?? null);
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoFocus) area.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (quote) area.current?.focus();
  }, [quote]);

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

  const typed = text.startsWith(SLASH) && !pickerOff ? text.slice(SLASH.length) : null;
  const picks = matchPrompts(prompts, typed);
  const picking = typed !== null && (prompts === null || picks.length > 0);

  useEffect(() => {
    if (typed === null || prompts !== null) return;
    let live = true;
    const load = async () => {
      try {
        const r = await api<{ prompts: Prompt[] }>("/api/library/prompts");
        if (live) setPrompts(r.prompts);
      } catch {
        if (live) setPrompts([]);
      }
    };
    load();
    return () => {
      live = false;
    };
  }, [typed, prompts]);

  function choose(p: Prompt) {
    setText(p.prompt);
    setPick(0);
    area.current?.focus();
  }

  /** Arrow keys, Enter, Tab and Escape while the "/" prompt list is open. Returns true when the key was used. */
  function pickerKey(e: React.KeyboardEvent<HTMLTextAreaElement>): boolean {
    if (!picking || !picks.length) return false;
    const keys: Record<string, () => void> = {
      ArrowDown: () => setPick((i) => (i + 1) % picks.length),
      ArrowUp: () => setPick((i) => (i - 1 + picks.length) % picks.length),
      Enter: () => choose(picks[Math.min(pick, picks.length - 1)]),
      Tab: () => choose(picks[Math.min(pick, picks.length - 1)]),
      Escape: () => setPickerOff(true),
    };
    const act = keys[e.key];
    if (!act || e.shiftKey) return false;
    e.preventDefault();
    act();
    return true;
  }

  async function submit() {
    const t = text.trim();
    if (!t || busy || files.waiting) return;
    const on = Object.fromEntries(OUTSIDE.map((k) => [k, !!allowed?.[k] && sources[k]])) as OutsideSources;
    const sent = await onSend(t, { vaultId: fixedVault?.id ?? vault?.id ?? null, mode, sources: on, speed, plan: canPlan && plan, files: files.ready, ...(quote && { quote }) });
    if (sent === false) return;
    setText("");
    files.clear();
    onQuoteDone?.();
  }

  const chosen = fixedVault ?? vault;

  return (
    <div
      className={`composer ${over ? "drop" : ""}`}
      ref={wrap}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setOver(false);
        files.add(Array.from(e.dataTransfer.files));
      }}
    >
      {picking && (
        <div className="menu prompt-picker" role="listbox" aria-label="Saved prompts">
          <div className="menu-label">Saved prompts</div>
          {prompts === null && <div className="menu-label">Loading...</div>}
          {picks.map((p, i) => (
            <button
              key={p.id}
              type="button"
              role="option"
              aria-selected={i === pick}
              className={`menu-item ${i === pick ? "active" : ""}`}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setPick(i)}
              onClick={() => choose(p)}
            >
              <span>{p.title}</span>
              <span className="pp-text">{p.prompt}</span>
            </button>
          ))}
        </div>
      )}
      {quote && <QuotedPart text={quote} onRemove={onQuoteDone} />}
      <AttachedFiles items={files.items} note={files.note} onRemove={files.remove} />
      <textarea
        ref={area}
        value={text}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          setPick(0);
          if (!next.startsWith(SLASH)) setPickerOff(false);
        }}
        placeholder={mode === "draft" ? "Describe what you want drafted..." : placeholder}
        title="Type / to use a saved prompt"
        maxLength={20000}
        rows={2}
        aria-label="Message"
        onKeyDown={(e) => {
          if (pickerKey(e)) return;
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
        <input
          ref={picker}
          type="file"
          accept={CHAT_ACCEPT}
          multiple
          hidden
          data-testid="attach-input"
          onChange={(e) => {
            files.add(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <button type="button" className="icon-btn" aria-label="Attach files" title="Attach files" onClick={() => picker.current?.click()}>
          <Paperclip size={17} />
        </button>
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
        {allowed && OUTSIDE.some((k) => allowed[k]) && (
          <div className="rel">
            <button
              type="button"
              className={`icon-btn ${OUTSIDE.some((k) => sources[k]) ? "on" : ""}`}
              aria-label="Outside sources"
              title="Outside sources"
              onClick={() => setSrcMenu((m) => !m)}
            >
              <Globe size={17} />
            </button>
            {srcMenu && (
              <div className="menu" style={{ bottom: 38, left: 0, width: 270 }}>
                <div className="menu-label">Also search</div>
                {OUTSIDE.filter((k) => allowed[k]).map((k) => {
                  const Icon = SOURCE_ICONS[k];
                  return (
                    <button key={k} type="button" className="menu-item" onClick={() => setSources((x) => ({ ...x, [k]: !x[k] }))}>
                      <Icon size={15} />
                      <span>{OUTSIDE_NAMES[k].menu}</span>
                      {sources[k] && <Check size={15} className="check" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
        {OUTSIDE.filter((k) => allowed?.[k] && sources[k]).map((k) => {
          const Icon = SOURCE_ICONS[k];
          return (
            <span className="chip" key={k}>
              <Icon size={13} /> {OUTSIDE_NAMES[k].chip}
              <button type="button" aria-label={offLabel(k)} onClick={() => setSources((x) => ({ ...x, [k]: false }))}>
                <X size={13} />
              </button>
            </span>
          );
        })}
        <span className="spacer" />
        {canPlan && (
          <button
            type="button"
            className={`chip toggle ${plan ? "on" : ""}`}
            onClick={() => setPlan((p) => !p)}
            aria-pressed={plan}
            title="Write a plan you can edit and approve before Whitlock starts. For big tasks."
          >
            <ListChecks size={13} /> Plan first
          </button>
        )}
        <button
          type="button"
          className={`chip toggle ${speed === "fast" ? "on" : ""}`}
          onClick={() => setSpeed((v) => (v === "fast" ? "standard" : "fast"))}
          aria-pressed={speed === "fast"}
          aria-label="Fast answers"
          title={speed === "fast" ? "Fast: quicker, lighter answers. Click for Standard." : "Standard. Click for Fast: quicker, lighter answers."}
        >
          <Zap size={13} /> {speed === "fast" ? "Fast" : "Standard"}
        </button>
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
          <button type="button" className="send" onClick={submit} disabled={busy || !text.trim() || files.waiting} aria-label="Send">
            <ArrowUp size={17} />
          </button>
        )}
      </div>
    </div>
  );
}
