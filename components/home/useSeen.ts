"use client";

import { useEffect, useState, type RefObject } from "react";

/** True while at least `share` of the element is on screen. */
export function useSeen(ref: RefObject<HTMLElement | null>, share = 0.35): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: share });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, share]);
  return seen;
}
