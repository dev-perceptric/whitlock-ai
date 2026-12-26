"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type Entry = { id: string; title: string; n?: number };

/** The parts of an article. It stays beside the text on a wide screen, and opens from a button on a small one. */
export function Contents({ entries }: { entries: Entry[] }) {
  const [on, setOn] = useState("");
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const parts = entries.flatMap((e) => document.getElementById(e.id) ?? []);
    // A part is current from when its heading reaches the upper third until the next one does.
    const mark = () => setOn(parts.findLast((p) => p.getBoundingClientRect().top < innerHeight / 3)?.id ?? "");
    mark();
    addEventListener("scroll", mark, { passive: true });
    return () => removeEventListener("scroll", mark);
  }, [entries]);

  // Keeps the current part in view when the list is longer than the screen, without moving the page.
  useEffect(() => {
    const ol = list.current;
    const link = ol?.querySelector<HTMLElement>("[aria-current]");
    if (ol && link) ol.scrollTop = link.offsetTop - ol.clientHeight / 2;
  }, [on]);

  return (
    <nav className="b-toc" aria-label="Contents">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Contents<ChevronDown size={18} aria-hidden /></button>
      <ol ref={list} data-open={open || undefined}>
        {entries.map((e) => (
          <li key={e.id} data-tool={e.n ? "" : undefined}>
            <a href={`#${e.id}`} aria-current={e.id === on ? "true" : undefined} onClick={() => setOpen(false)}>{e.n ? `${e.n}. ` : ""}{e.title}</a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
