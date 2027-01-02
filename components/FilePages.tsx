"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { pageKind, type PageKind } from "@/lib/page-file";
import { mayLeave } from "@/lib/unsaved";
import { ReadView } from "./ReadView";

const PageView = dynamic(() => import("./PageView").then((m) => m.PageView), { ssr: false });

export type View = "read" | "pages";

/** A Word file has no fixed pages, so it opens for reading. A PDF opens as its real pages. */
export const firstView = (kind: PageKind | null): View => (kind === "pdf" ? "pages" : "read");

type Props = { documentId: string; vaultId: string; src: string; filename: string; /** An older version, or null. */ old: number | null; current: number; page: number | null; quote: string; startEditing: boolean };

/** The full document page: the file laid out for reading, with a switch to its real pages when it has them. */
export function FilePages({ documentId, vaultId, src, filename, old, current, page, quote, startEditing }: Props) {
  const router = useRouter();
  const kind = pageKind(filename);
  const [view, setView] = useState<View>(firstView(kind));
  return (
    <div className="space-top">
      {kind && <ViewSwitch view={view} onChange={setView} />}
      <div className="pdf-frame">
        {kind && view === "pages" ? (
          <PageView key={current} kind={kind} src={src} page={page} quote={quote} />
        ) : (
          <ReadView documentId={documentId} vaultId={vaultId} old={old} current={current} page={page} quote={quote} startEditing={startEditing} onSaved={() => router.refresh()} />
        )}
      </div>
    </div>
  );
}

export function ViewSwitch({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  return (
    <div className="seg" role="group" aria-label="How to show this file">
      {(["read", "pages"] as const).map((v) => (
        <button key={v} type="button" className={view === v ? "on" : ""} aria-pressed={view === v} onClick={async () => v !== view && (await mayLeave()) && onChange(v)}>
          {v === "pages" ? "Pages" : "Read"}
        </button>
      ))}
    </div>
  );
}
