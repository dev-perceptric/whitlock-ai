"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { pageKind } from "@/lib/page-file";
import { TextPages } from "./TextPages";

const PageView = dynamic(() => import("./PageView").then((m) => m.PageView), { ssr: false });

/** The full document page: the real pages of a PDF or Word file with a switch to the text, or just the text for other files. */
export function FilePages({ src, filename, pages, page, quote }: { src: string; filename: string; pages: string[]; page: number | null; quote: string }) {
  const kind = pageKind(filename);
  const [view, setView] = useState<"pages" | "text">(kind ? "pages" : "text");
  return (
    <div className="space-top">
      {kind && <ViewSwitch view={view} onChange={setView} />}
      {kind && view === "pages" ? (
        <div className="pdf-frame">
          <PageView kind={kind} src={src} page={page} quote={quote} />
        </div>
      ) : (
        <TextPages pages={pages} page={page} quote={quote} />
      )}
    </div>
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
