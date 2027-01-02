"use client";

import { Fragment, useEffect, useLayoutEffect, useRef } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { compareText } from "@/lib/compare";
import type { Block } from "@/lib/word-text";
import { sameSpot, type Spot, type Typing } from "./useTyping";

export type Shown = { start: number; end: number; on: boolean };

const MAX_HEADING = 6;
/** How many brackets deep a clause is: "3.2(a)(i)" is 2. */
const depthOf = (section: string) => section.split("(").length - 1;

/** A block's words, with bold parts and found words marked. */
function Words({ text, bold = [], marks = [] }: { text: string; bold?: [number, number][]; marks?: Shown[] }) {
  if (!bold.length && !marks.length) return text;
  const cuts = Array.from(new Set([0, text.length, ...bold.flat(), ...marks.flatMap((m) => [m.start, m.end])])).sort((a, b) => a - b);
  return cuts.slice(0, -1).map((from, k) => {
    const part = text.slice(from, cuts[k + 1]);
    const mark = marks.find((m) => m.start <= from && from < m.end);
    const strong = bold.some(([a, b]) => a <= from && from < b) ? <strong>{part}</strong> : part;
    return mark ? <mark key={from} className={mark.on ? "on" : undefined}>{strong}</mark> : <Fragment key={from}>{strong}</Fragment>;
  });
}

/** What changed, with old words struck out and new ones underlined. */
function Changed({ was, now }: { was: string; now: string }) {
  return compareText(was, now).map((p, k) => (p.kind === "removed" ? <del key={k}>{p.text}</del> : p.kind === "added" ? <ins key={k}>{p.text}</ins> : <Fragment key={k}>{p.text}</Fragment>));
}

/** Where in the words a click landed, so the cursor opens there. */
function caretFrom(e: React.MouseEvent<HTMLElement>, length: number): number {
  const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  const pos = doc.caretPositionFromPoint?.(e.clientX, e.clientY);
  const old = pos ? null : doc.caretRangeFromPoint?.(e.clientX, e.clientY);
  const [node, offset] = pos ? [pos.offsetNode, pos.offset] : old ? [old.startContainer, old.startOffset] : [null, 0];
  if (!node || !e.currentTarget.contains(node)) return length;
  const walk = document.createTreeWalker(e.currentTarget, NodeFilter.SHOW_TEXT);
  let before = 0;
  for (let n = walk.nextNode(); n && n !== node; n = walk.nextNode()) if (!n.parentElement?.closest("del")) before += (n as Text).length;
  return Math.min(length, before + offset);
}

type BoxProps = { text: string; label: string; caret: number; typing: Typing; spot: Spot; move: (by: 1 | -1) => void };

/** One paragraph open for typing. Enter starts a new paragraph, and Shift+Enter a new line. */
function TypeBox({ text, label, caret, typing, spot, move }: BoxProps) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "0";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    box.current?.setSelectionRange(caret, caret);
    box.current?.scrollIntoView({ block: "nearest" });
  }, [caret]);

  function keys(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing) return;
    const { selectionStart: from, selectionEnd: to } = e.currentTarget;
    const act = (fn: () => void) => {
      e.preventDefault();
      fn();
    };
    if (e.key === "Enter" && !e.shiftKey) act(() => typing.split(spot, text.slice(0, from) + text.slice(to), from));
    else if (e.key === "Escape") act(() => typing.setAt(null));
    else if (e.key === "Backspace" && !text) act(() => typing.remove(spot));
    else if (e.key === "ArrowUp" && from === 0 && to === 0) act(() => move(-1));
    else if (e.key === "ArrowDown" && from === text.length) act(() => move(1));
  }
  return (
    <span className="read-type">
      <textarea ref={box} rows={1} value={text} spellCheck aria-label={label} onChange={(e) => typing.set(spot, e.target.value)} onKeyDown={keys} />
      <button type="button" className="icon-btn" title="Delete paragraph" aria-label="Delete paragraph" onMouseDown={(e) => e.preventDefault()} onClick={() => typing.remove(spot)}>
        <Trash2 size={15} />
      </button>
    </span>
  );
}

type Props = { block: Block; marks?: Shown[]; typing: Typing | null; move: (spot: Spot, by: 1 | -1) => void };

/** One paragraph: its number, its words, and the new paragraphs typed after it. */
export function ReadBlock({ block: b, marks, typing, move }: Props) {
  const now = typing?.edits.texts[b.i];
  const fresh = typing?.edits.added[b.i] ?? [];
  const canType = typing && b.i >= 0;
  // Empty lines are only spacing in Word. New text can still follow them.
  if (!b.text.trim() && !b.label && !fresh.length && now === undefined) return null;
  const name = [b.label || b.section, "paragraph"].filter(Boolean).join(" ");

  const words = (spot: Spot, text: string, show: React.ReactNode) => {
    if (!canType) return show;
    if (sameSpot(typing.at?.spot ?? null, spot)) return <TypeBox text={text} label={`Edit ${name}`} caret={typing.at?.caret ?? 0} typing={typing} spot={spot} move={(by) => move(spot, by)} />;
    const open = (caret: number) => typing.setAt({ spot, caret });
    return (
      <span className="read-open" role="button" tabIndex={0} aria-label={`Edit ${name}: ${text}`} onClick={(e) => open(caretFrom(e, text.length))} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), open(text.length))}>
        {show || <br />}
      </span>
    );
  };

  const gone = now === null;
  const body = gone ? (
    <span className="read-gone">
      <del>{b.text}</del>
      <button type="button" className="btn ghost sm" onClick={() => typing?.restore(b.i)}>
        <RotateCcw size={13} /> Put back
      </button>
    </span>
  ) : (
    words({ i: b.i }, now ?? b.text, now !== undefined ? <Changed was={b.text} now={now} /> : <Words text={b.text} bold={b.bold} marks={marks} />)
  );
  const Tag = b.level ? (`h${Math.min(MAX_HEADING, b.level + 1)}` as "h2") : "div";
  return (
    <>
      <Tag className={`read-block ${now !== undefined ? "changed" : ""}`} data-block={b.i} style={{ "--deep": b.level || b.cell ? 0 : depthOf(b.section) } as React.CSSProperties}>
        {b.label && <span className="read-no">{b.label}</span>}
        <span className="read-words">{body}</span>
      </Tag>
      {fresh.map((n) => (
        <div key={n.id} className="read-block changed" style={{ "--deep": depthOf(b.section) } as React.CSSProperties}>
          {b.label && <span className="read-no" />}
          <span className="read-words">{words({ i: b.i, id: n.id }, n.text, <ins>{n.text}</ins>)}</span>
        </div>
      ))}
    </>
  );
}
