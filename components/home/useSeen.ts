"use client";

import { useEffect, useState, type RefObject } from "react";

/** True while at least `share` of the element is on screen. With `once`, it stays true after the first time. */
export function useSeen(ref: RefObject<HTMLElement | null>, share = 0.35, once = false): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        setSeen(e.isIntersecting);
        if (once && e.isIntersecting) io.disconnect();
      },
      { threshold: share },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, share, once]);
  return seen;
}
