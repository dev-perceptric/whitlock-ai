"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

const GAP = 6;
const EDGE = 8;

/**
 * A panel that opens under a control, or above it when there is no room below. It sits on top of
 * the page, so a table or card that scrolls never cuts it off.
 */
export function Floating({ anchor, onClose, className = "", matchWidth = false, children }: { anchor: React.RefObject<HTMLElement | null>; onClose: () => void; className?: string; matchWidth?: boolean; children: React.ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  // Runs after every render, because filtering a list changes its height.
  useLayoutEffect(() => {
    const place = () => {
      const el = panel.current;
      const at = anchor.current?.getBoundingClientRect();
      if (!el || !at) return;
      if (matchWidth) el.style.minWidth = `${at.width}px`;
      const below = window.innerHeight - at.bottom - GAP - EDGE;
      const above = at.top - GAP - EDGE;
      el.style.maxHeight = "";
      const up = el.offsetHeight > below && above > below;
      const height = Math.min(el.offsetHeight, up ? above : below);
      el.style.maxHeight = `${height}px`;
      el.style.top = `${up ? at.top - GAP - height : at.bottom + GAP}px`;
      el.style.left = `${Math.max(EDGE, Math.min(at.left, window.innerWidth - el.offsetWidth - EDGE))}px`;
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  });

  useEffect(() => {
    const outside = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !anchor.current?.contains(t)) close.current();
    };
    window.addEventListener("mousedown", outside);
    return () => window.removeEventListener("mousedown", outside);
  }, [anchor]);

  return createPortal(
    <div ref={panel} className={`floating ${className}`}>
      {children}
    </div>,
    document.body,
  );
}
