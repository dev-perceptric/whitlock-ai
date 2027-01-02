"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Download, ExternalLink, X } from "lucide-react";
import { pageKind } from "@/lib/page-file";
import { placeName } from "@/lib/sections";
import { mayLeave } from "@/lib/unsaved";
import { FileIcon } from "./FileIcon";
import { ReadView } from "./ReadView";
import { TranslateText } from "./Translate";
import { firstView, ViewSwitch, type View } from "./FilePages";

const PageView = dynamic(() => import("./PageView").then((m) => m.PageView), { ssr: false });

export type DocTarget = { documentId: string; vaultId: string; filename: string; page: number | null; section?: string; quote: string };

const LINK_QUOTE_CHARS = 500;

/** Move between the sources of one answer without closing the panel. */
export type SourceSteps = { at: number; total: number; go: (by: 1 | -1) => void };

/** Side panel that shows a file with the cited quote marked: its real pages, or its text laid out for reading. */
export function DocPanel({ target, onClose, steps }: { target: DocTarget; onClose: () => void; steps?: SourceSteps }) {
  const kind = pageKind(target.filename);
  const [picked, setPicked] = useState<{ documentId: string; view: View } | null>(null);
  const view = picked?.documentId === target.documentId ? picked.view : firstView(kind);
  const place = placeName(target);
  const leave = async (go: () => void) => {
    if (await mayLeave()) go();
  };

  const full = `/vault/${target.vaultId}/documents/${target.documentId}${target.page ? `?page=${target.page}&q=${encodeURIComponent(target.quote.slice(0, LINK_QUOTE_CHARS))}#page-${target.page}` : ""}`;
  return (
    <div className="docview">
      <div className="docview-head">
        <FileIcon name={target.filename} />
        <div className="t ellipsis">
          {target.filename}
          {place && <span className="muted"> · {place}</span>}
        </div>
        <span className="spacer" />
        {steps && steps.total > 1 && (
          <>
            <button className="icon-btn" onClick={() => leave(() => steps.go(-1))} disabled={steps.at <= 0} aria-label="Previous source">
              <ChevronLeft size={16} />
            </button>
            <span className="small muted nowrap">
              {steps.at + 1} of {steps.total}
            </span>
            <button className="icon-btn" onClick={() => leave(() => steps.go(1))} disabled={steps.at >= steps.total - 1} aria-label="Next source">
              <ChevronRight size={16} />
            </button>
          </>
        )}
        <a className="icon-btn" href={full} title="Open full page" aria-label="Open full page">
          <ExternalLink size={16} />
        </a>
        <a className="icon-btn" href={`/api/documents/${target.documentId}/file`} title="Download" aria-label="Download">
          <Download size={16} />
        </a>
        <button className="icon-btn" onClick={() => leave(onClose)} aria-label="Close document">
          <X size={17} />
        </button>
      </div>
      {(kind || target.quote) && (
        <div className="docview-tools">
          {kind && <ViewSwitch view={view} onChange={(v) => setPicked({ documentId: target.documentId, view: v })} />}
          <span className="spacer" />
          {target.quote && <TranslateText key={target.quote} text={target.quote} small />}
        </div>
      )}
      {kind && view === "pages" ? (
        <PageView kind={kind} src={`/api/documents/${target.documentId}/file`} page={target.page} quote={target.quote} />
      ) : (
        <ReadView key={target.documentId} documentId={target.documentId} vaultId={target.vaultId} page={target.page} quote={target.quote} />
      )}
    </div>
  );
}
