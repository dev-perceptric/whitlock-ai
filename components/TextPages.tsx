"use client";

import { useEffect, useRef } from "react";
import { findQuote } from "@/lib/highlight";

/** A file's words, page by page, with the quote marked. Used for Word and text files, and as the Text view of a PDF. */
export function TextPages({ pages, page, quote }: { pages: string[]; page: number | null; quote: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current?.querySelector("mark") ?? (page ? box.current?.querySelector(`[data-page="${page}"]`) : null);
    el?.scrollIntoView({ block: "center" });
  }, [pages, page, quote]);
  return (
    <div ref={box}>
      {pages.map((text, i) => {
        const n = i + 1;
        const hit = quote && (page === n || (!page && i === 0)) ? findQuote(text, quote) : null;
        return (
          <div className="doc-page" data-page={n} id={`page-${n}`} key={n}>
            <div className="pno">Page {n}</div>
            {!text.trim() && <span className="muted">(No text on this page)</span>}
            {hit ? (
              <>
                {text.slice(0, hit[0])}
                <mark>{text.slice(hit[0], hit[1])}</mark>
                {text.slice(hit[1])}
              </>
            ) : (
              text
            )}
          </div>
        );
      })}
    </div>
  );
}
