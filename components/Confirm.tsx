"use client";

import { useEffect, useRef, useState } from "react";

// Whitlock's own yes/no box, used in place of the browser's. Any client code can ask:
//   if (!(await confirmBox("Delete this thread?", "Delete"))) return;

type Ask = { text: string; action: string; copy?: string; notice?: boolean; answer: (yes: boolean) => void };

let show: ((ask: Ask) => void) | null = null;
const open = (ask: Omit<Ask, "answer">) =>
  new Promise<boolean>((answer) => {
    if (show) show({ ...ask, answer });
    else answer(false);
  });

/** Ask a yes/no question. "action" is the word on the yes button, such as "Delete". */
export const confirmBox = (text: string, action: string) => open({ text, action });

/** Tell the person something they need to see, with text to copy when there is any. */
export const noticeBox = async (text: string, copy?: string) => void (await open({ text, copy, action: "OK", notice: true }));

/** Splits "Delete this? It cannot be undone." into the question and the rest. */
function parts(text: string): [string, string] {
  const end = text.indexOf("? ") + 1;
  return end ? [text.slice(0, end), text.slice(end + 1)] : [text, ""];
}

/** Draws the box. It lives once in the app's layout. */
export function ConfirmHost() {
  const [ask, setAsk] = useState<Ask | null>(null);
  const back = useRef<Element | null>(null);
  useEffect(() => {
    show = (next) => {
      back.current = document.activeElement;
      setAsk((old) => {
        old?.answer(false);
        return next;
      });
    };
    return () => {
      show = null;
    };
  }, []);
  if (!ask) return null;

  const done = (yes: boolean) => {
    ask.answer(yes);
    setAsk(null);
    if (back.current instanceof HTMLElement) back.current.focus();
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      done(false);
    }
    if (e.key !== "Tab") return;
    // Keep Tab inside the box until it is answered.
    const stops = [...e.currentTarget.querySelectorAll<HTMLElement>("button, input")];
    const last = e.shiftKey ? stops[0] : stops.at(-1);
    if (document.activeElement !== last) return;
    e.preventDefault();
    (e.shiftKey ? stops.at(-1) : stops[0])?.focus();
  };
  const [question, rest] = parts(ask.text);
  return (
    <div className="overlay confirm-over" onMouseDown={() => done(false)}>
      <div className="confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-q" aria-describedby={rest ? "confirm-rest" : undefined} onKeyDown={keys} onMouseDown={(e) => e.stopPropagation()} data-testid="confirm">
        <p className="confirm-q" id="confirm-q">
          {question}
        </p>
        {rest && (
          <p className="muted" id="confirm-rest">
            {rest}
          </p>
        )}
        {ask.copy && <input type="text" readOnly value={ask.copy} aria-label="Text to copy" onFocus={(e) => e.target.select()} />}
        <div className="form-actions">
          {!ask.notice && (
            <button type="button" className="btn secondary" autoFocus onClick={() => done(false)}>
              Cancel
            </button>
          )}
          <button type="button" className="btn" autoFocus={ask.notice} onClick={() => done(true)} data-testid="confirm-yes">
            {ask.action}
          </button>
        </div>
      </div>
    </div>
  );
}
