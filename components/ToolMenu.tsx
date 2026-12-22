"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

const EDGE = 8;

/**
 * One button that opens a list of tools, so a top bar stays short. The tools keep their place on the page while the
 * list is closed: a setup screen or a message one of them opened stays up, and a tool that is still working shows
 * beside the button (mark it with aria-busy).
 */
export function ToolMenu({ label, icon, small = false, main = false, iconOnly = false, testId, children }: { label: string; icon: React.ReactNode; small?: boolean; main?: boolean; iconOnly?: boolean; testId?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    };
    window.addEventListener("mousedown", outside);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", outside);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Line the list up with the button's right edge, and keep all of it on the screen.
  useLayoutEffect(() => {
    if (!open || !list.current || !box.current || !button.current) return;
    const width = list.current.offsetWidth;
    const left = Math.max(EDGE, Math.min(button.current.getBoundingClientRect().right - width, window.innerWidth - width - EDGE));
    list.current.style.left = `${left - box.current.getBoundingClientRect().left}px`;
  }, [open]);

  function picked(e: React.MouseEvent) {
    if (!open || !(e.target as Element).closest("button, a")) return;
    // Focus goes back to a button that is still there, so closing a setup screen returns to it.
    button.current?.focus();
    setOpen(false);
  }

  return (
    <div className="tool-menu" ref={box}>
      <button ref={button} type="button" className={iconOnly ? "icon-btn tool-more" : `btn ${main ? "" : "secondary"} ${small ? "sm" : ""}`} aria-label={iconOnly ? label : undefined} title={iconOnly ? label : undefined} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} data-testid={testId}>
        {icon} {!iconOnly && label} {!iconOnly && <ChevronDown size={14} />}
      </button>
      <div id={id} ref={list} className={`tool-list ${open ? "open" : ""}`} onClick={picked}>
        {children}
      </div>
    </div>
  );
}
