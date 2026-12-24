"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const WAIT_MS = 800;

export type SaveState = "idle" | "saving" | "saved" | "failed";

/**
 * Saves the latest value a moment after the last change, one save at a time.
 * Whatever is still waiting is sent when the screen closes, and leaving the page first asks to confirm.
 */
export function useAutosave<T>(save: (value: T) => Promise<unknown>): { state: SaveState; change: (value: T) => void; retry: () => void } {
  const [state, setState] = useState<SaveState>("idle");
  const waiting = useRef<{ value: T } | null>(null);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saver = useRef(save);
  useEffect(() => {
    saver.current = save;
  });

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (busy.current) return;
    busy.current = true;
    while (waiting.current) {
      const next = waiting.current;
      waiting.current = null;
      setState("saving");
      try {
        await saver.current(next.value);
        setState("saved");
      } catch {
        // Keep it for the next try, unless something newer is already waiting.
        waiting.current ??= next;
        setState("failed");
        break;
      }
    }
    busy.current = false;
  }, []);

  const change = useCallback(
    (value: T) => {
      waiting.current = { value };
      setState("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), WAIT_MS);
    },
    [flush],
  );

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (waiting.current || busy.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      void flush();
    };
  }, [flush]);

  return { state, change, retry: () => void flush() };
}
