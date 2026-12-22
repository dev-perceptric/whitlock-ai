"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MessageSquareQuote } from "lucide-react";

const ANSWER = '[id^="answer-"]';
const MIN_CHARS = 3;
const GAP = 8;
const EDGE = 8;
/** Wait for the selection to settle, because dragging changes it many times a second. */
const SETTLE_MS = 200;

type Picked = { text: string; top: number; bottom: number; middle: number };

function picked(): Picked | null {
  const sel = window.getSelection();
  if (!sel?.rangeCount || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  const answer = (n: Node) => (n instanceof Element ? n : n.parentElement)?.closest(ANSWER) ?? null;
  const from = answer(range.startContainer);
  const text = sel.toString().trim();
  if (!from || from !== answer(range.endContainer) || text.length < MIN_CHARS) return null;
  const box = range.getBoundingClientRect();
  return { text, top: box.top, bottom: box.bottom, middle: box.left + box.width / 2 };
}

/** A small button by any text selected inside an answer, to ask a question about just that part. */
export function AskAbout({ onAsk }: { onAsk: (text: string) => void }) {
  const [at, setAt] = useState<Picked | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const look = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setAt(picked()), SETTLE_MS);
    };
    const hide = () => setAt(null);
    document.addEventListener("selectionchange", look);
    window.addEventListener("scroll", hide, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", look);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  useEffect(() => {
    const el = button.current;
    if (!at || !el) return;
    const above = at.top - el.offsetHeight - GAP;
    el.style.top = `${above > EDGE ? above : at.bottom + GAP}px`;
    el.style.left = `${Math.max(EDGE, Math.min(at.middle - el.offsetWidth / 2, window.innerWidth - el.offsetWidth - EDGE))}px`;
  }, [at]);

  if (!at) return null;
  return createPortal(
    <button
      ref={button}
      type="button"
      className="btn sm ask-about"
      data-testid="ask-about"
      // Keep the selection while the button is pressed.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        onAsk(at.text);
        window.getSelection()?.removeAllRanges();
        setAt(null);
      }}
    >
      <MessageSquareQuote size={14} /> Ask about this
    </button>,
    document.body,
  );
}
