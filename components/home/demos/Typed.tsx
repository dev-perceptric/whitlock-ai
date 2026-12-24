"use client";

import { useEffect, useState } from "react";

const LETTER_MS = 24;

/** Text that types itself out, on the clock, so it takes the same time on a slow computer. Screen readers get the whole line at once. */
export function Typed({ text, onDone }: { text: string; onDone?: () => void }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const letter = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : LETTER_MS;
    const began = performance.now();
    let frame = requestAnimationFrame(function type(now) {
      const shown = letter ? Math.min(text.length, Math.max(0, Math.floor((now - began) / letter))) : text.length;
      setN(shown);
      if (shown < text.length) frame = requestAnimationFrame(type);
      else onDone?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [text, onDone]);
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{text.slice(0, n)}<span className="g-rest">{text.slice(n)}</span></span>
    </>
  );
}
