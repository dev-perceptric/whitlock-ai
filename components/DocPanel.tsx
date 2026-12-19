"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ExternalLink, X } from "lucide-react";
import { api } from "@/lib/client";
import { findQuote } from "@/lib/highlight";
import { FileIcon } from "./FileIcon";
import { TranslateText } from "./Translate";

export type DocTarget = { documentId: string; vaultId: string; filename: string; page: number | null; quote: string };

/** Side panel that shows a document's text and highlights the cited quote. */
export function DocPanel({ target, onClose }: { target: DocTarget; onClose: () => void }) {
  const [pages, setPages] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    setPages(null);
    setError("");
    api<{ pages: string[] }>(`/api/documents/${target.documentId}/pages`)
      .then((r) => live && setPages(r.pages))
      .catch((e) => live && setError((e as Error).message));
    return () => {
      live = false;
    };
  }, [target.documentId]);

  useEffect(() => {
    if (!pages || !body.current) return;
    const el = body.current.querySelector("mark") ?? (target.page ? body.current.querySelector(`#dp-page-${target.page}`) : null);
    el?.scrollIntoView({ block: "center" });
  }, [pages, target.page, target.quote]);

  return (
    <div className="docview">
      <div className="docview-head">
        <FileIcon name={target.filename} />
        <div className="t ellipsis">
          {target.filename}
          {target.page ? <span className="muted"> · page {target.page}</span> : null}
        </div>
        <span className="spacer" />
        <a className="icon-btn" href={`/vault/${target.vaultId}/documents/${target.documentId}${target.page ? `?page=${target.page}&q=${encodeURIComponent(target.quote.slice(0, 500))}#page-${target.page}` : ""}`} title="Open full page" aria-label="Open full page">
          <ExternalLink size={16} />
        </a>
        <a className="icon-btn" href={`/api/documents/${target.documentId}/file`} title="Download" aria-label="Download">
          <Download size={16} />
        </a>
        <button className="icon-btn" onClick={onClose} aria-label="Close document">
          <X size={17} />
        </button>
      </div>
      <div className="docview-body" ref={body}>
        {error && <div className="alert error">{error}</div>}
        {!pages && !error && (
          <div className="step-line">
            <span className="spin" /> Opening document...
          </div>
        )}
        {pages && target.quote && (
          <div className="dp-quote">
            <TranslateText key={target.quote} text={target.quote} small />
          </div>
        )}
        {pages?.map((text, i) => {
          const n = i + 1;
          const hit = target.quote && (target.page === n || (!target.page && i === 0)) ? findQuote(text, target.quote) : null;
          return (
            <div className="doc-page" id={`dp-page-${n}`} key={i}>
              <div className="pno">Page {n}</div>
              {!text.trim() ? (
                <span className="muted">(No text on this page)</span>
              ) : hit ? (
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
    </div>
  );
}
