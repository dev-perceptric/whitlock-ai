"use client";

import { useEffect, useMemo, useRef } from "react";
import { findInPages, type QuoteHit } from "@/lib/highlight";

/** What to say when the quote is not where the answer said it was. */
function noteFor(quote: string, cited: number | null, found: QuoteHit | null): string {
  if (!quote.trim()) return "";
  if (!found) return "The quote could not be found in this file's text.";
  if (!found.whole) return `Only the start of the quote was found, on page ${found.page}. Please check the words around it.`;
  return cited && found.page !== cited ? `The quote is on page ${found.page}.` : "";
}

/** A file's words, page by page, with the quote marked. Used for Word and text files, and as the Text view of a PDF. */
export function TextPages({ pages, page, quote }: { pages: string[]; page: number | null; quote: string }) {
  const box = useRef<HTMLDivElement>(null);
  const found = useMemo(() => findInPages(pages, quote, page), [pages, quote, page]);
  const note = noteFor(quote, page, found);
  useEffect(() => {
    const el = box.current?.querySelector("mark") ?? (page ? box.current?.querySelector(`[data-page="${page}"]`) : null);
    el?.scrollIntoView({ block: "center" });
  }, [pages, page, quote]);
  return (
    <div ref={box}>
      {note && (
        <p className="small muted" role="status">
          {note}
        </p>
      )}
      {pages.map((text, i) => {
        const n = i + 1;
        const hit = found?.page === n ? found.at : null;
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
