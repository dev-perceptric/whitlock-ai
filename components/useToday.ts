"use client";

import { useSyncExternalStore } from "react";
import { today } from "@/lib/typed-day";

const CHECK_MS = 30_000;
const ISO_LEN = 10;

/** Looks again every half minute and when the page comes back into view, so a page left open overnight moves on to the new day. */
function watch(changed: () => void): () => void {
  const timer = setInterval(changed, CHECK_MS);
  document.addEventListener("visibilitychange", changed);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", changed);
  };
}

/** Today where the person is, as YYYY-MM-DD. Until the page runs in their browser, it is the UTC date. */
export const useToday = (): string => useSyncExternalStore(watch, () => today(), () => new Date().toISOString().slice(0, ISO_LEN));
