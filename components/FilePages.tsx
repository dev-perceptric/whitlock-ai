"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { TextPages } from "./TextPages";

const PdfView = dynamic(() => import("./PdfView").then((m) => m.PdfView), { ssr: false });

/** The full document page: a PDF's real pages with a switch to its text, or just the text for other files. */
export function FilePages({ src, isPdf, pages, page, quote }: { src: string; isPdf: boolean; pages: string[]; page: number | null; quote: string }) {
  const [view, setView] = useState<"pages" | "text">(isPdf ? "pages" : "text");
  return (
    <>
      {isPdf && <ViewSwitch view={view} onChange={setView} />}
      {view === "pages" ? (
        <div className="pdf-frame">
          <PdfView src={src} page={page} quote={quote} />
        </div>
      ) : (
        <TextPages pages={pages} page={page} quote={quote} />
      )}
    </>
  );
}

export function ViewSwitch({ view, onChange }: { view: "pages" | "text"; onChange: (v: "pages" | "text") => void }) {
  return (
    <div className="seg" role="group" aria-label="How to show this file">
      {(["pages", "text"] as const).map((v) => (
        <button key={v} type="button" className={view === v ? "on" : ""} aria-pressed={view === v} onClick={() => onChange(v)}>
          {v === "pages" ? "Pages" : "Text"}
        </button>
      ))}
    </div>
  );
}
