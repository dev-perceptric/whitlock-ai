"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download, ExternalLink, X } from "lucide-react";
import { api } from "@/lib/client";
import { pageKind } from "@/lib/page-file";
import { FileIcon } from "./FileIcon";
import { TextPages } from "./TextPages";
import { TranslateText } from "./Translate";
import { ViewSwitch } from "./FilePages";

const PageView = dynamic(() => import("./PageView").then((m) => m.PageView), { ssr: false });

export type DocTarget = { documentId: string; vaultId: string; filename: string; page: number | null; quote: string };

const LINK_QUOTE_CHARS = 500;

/** Move between the sources of one answer without closing the panel. */
export type SourceSteps = { at: number; total: number; go: (by: 1 | -1) => void };

/** Side panel that shows a file with the cited quote marked: the real pages of a PDF or Word file, or the text of other files. */
export function DocPanel({ target, onClose, steps }: { target: DocTarget; onClose: () => void; steps?: SourceSteps }) {
  const kind = pageKind(target.filename);
  const [view, setView] = useState<"pages" | "text">("pages");
  const [pages, setPages] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const asText = !kind || view === "text";

  useEffect(() => {
    setPages(null);
    setError("");
  }, [target.documentId]);

  useEffect(() => {
    if (!asText) return;
    let live = true;
    api<{ pages: string[] }>(`/api/documents/${target.documentId}/pages`)
      .then((r) => live && setPages(r.pages))
      .catch((e) => live && setError((e as Error).message));
    return () => {
      live = false;
    };
  }, [target.documentId, asText]);

  const full = `/vault/${target.vaultId}/documents/${target.documentId}${target.page ? `?page=${target.page}&q=${encodeURIComponent(target.quote.slice(0, LINK_QUOTE_CHARS))}#page-${target.page}` : ""}`;
  return (
    <div className="docview">
      <div className="docview-head">
        <FileIcon name={target.filename} />
        <div className="t ellipsis">
          {target.filename}
          {target.page ? <span className="muted"> · page {target.page}</span> : null}
        </div>
        <span className="spacer" />
        {steps && steps.total > 1 && (
          <>
            <button className="icon-btn" onClick={() => steps.go(-1)} disabled={steps.at <= 0} aria-label="Previous source">
              <ChevronLeft size={16} />
            </button>
            <span className="small muted nowrap">
              {steps.at + 1} of {steps.total}
            </span>
            <button className="icon-btn" onClick={() => steps.go(1)} disabled={steps.at >= steps.total - 1} aria-label="Next source">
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
        <button className="icon-btn" onClick={onClose} aria-label="Close document">
          <X size={17} />
        </button>
      </div>
      {(kind || target.quote) && (
        <div className="docview-tools">
          {kind && <ViewSwitch view={view} onChange={setView} />}
          <span className="spacer" />
          {target.quote && <TranslateText key={target.quote} text={target.quote} small />}
        </div>
      )}
      {kind && !asText ? (
        <PageView kind={kind} src={`/api/documents/${target.documentId}/file`} page={target.page} quote={target.quote} />
      ) : (
        <div className="docview-body">
          {error && <div className="alert error">{error}</div>}
          {!pages && !error && (
            <div className="step-line">
              <span className="spin" /> Opening document...
            </div>
          )}
          {pages && <TextPages pages={pages} page={target.page} quote={target.quote} />}
        </div>
      )}
    </div>
  );
}
