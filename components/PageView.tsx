"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Search, X, ZoomIn, ZoomOut } from "lucide-react";
import { MAX_ZOOM, MIN_ZOOM, problemOf, ZOOM_STEP, type PageFile, type PageKind, type PageProblem } from "@/lib/page-file";

const PROBLEM: Record<PageProblem, string> = {
  locked: "This file is locked with a password, so its pages cannot be shown here.",
  broken: "This file looks damaged, so its pages cannot be shown here.",
  gone: "This file is no longer available, or you do not have access to it.",
  network: "The file could not be loaded. Please check your connection and try again.",
};
const NOTE = {
  marked: "",
  part: "Only the start of the quote was found, so this may be a different passage. Please check the words around it.",
  scan: "This page is a scan, so the quote cannot be marked on the picture. The Read view shows the words Whitlock read.",
  missing: "The quote could not be marked on the page. The Read view shows the words Whitlock read.",
};
const PERCENT = 100;
const RESIZE_WAIT_MS = 150;
const WHEEL_STEP = 0.1;

/** The code for each kind of file loads only when one is opened. */
const OPEN: Record<PageKind, (src: string, box: HTMLElement, signal: AbortSignal) => Promise<PageFile>> = {
  pdf: async (...args) => (await import("@/lib/pdf-pages")).PdfPages.open(...args),
  word: async (...args) => (await import("@/lib/word-pages")).WordPages.open(...args),
};

type Props = {
  kind: PageKind;
  /** Where the file's bytes come from. */
  src: string;
  page: number | null;
  quote: string;
};

/** A PDF's or Word file's pages, with the quote marked, zoom, find and page jump. */
export function PageView({ kind, src, page, quote }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<PageFile | null>(null);
  const [ready, setReady] = useState(0);
  const [problem, setProblem] = useState<PageProblem | null>(null);
  const [tries, setTries] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [here, setHere] = useState("1");
  const [note, setNote] = useState("");
  const [finding, setFinding] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ctrl = new AbortController();
    setReady(0);
    setProblem(null);
    OPEN[kind](src, el, ctrl.signal).then(
      (v) => {
        if (ctrl.signal.aborted) return v.close();
        view.current = v;
        setReady(v.count);
      },
      (err) => {
        if (ctrl.signal.aborted) return;
        console.warn("Page view", err);
        setProblem(problemOf(err));
      },
    );
    const state = { timer: 0 };
    const sizes = new ResizeObserver(() => {
      window.clearTimeout(state.timer);
      state.timer = window.setTimeout(() => view.current?.resize(), RESIZE_WAIT_MS);
    });
    sizes.observe(el);
    return () => {
      ctrl.abort();
      sizes.disconnect();
      window.clearTimeout(state.timer);
      view.current?.close();
      view.current = null;
    };
  }, [kind, src, tries]);

  useEffect(() => {
    const v = view.current;
    if (!ready || !v) return;
    setNote("");
    if (!quote) {
      if (page) v.goTo(page);
      return;
    }
    v.showQuote(quote, page).then((r) => view.current === v && setNote(NOTE[r]), () => setNote(NOTE.missing));
  }, [ready, page, quote]);

  const zoomTo = (z: number) => setZoom(view.current?.setZoom(z) ?? 1);
  usePinch(box, zoom, zoomTo);

  if (problem) {
    return (
      <div className="pdf-problem">
        <div className="alert error">{PROBLEM[problem]}</div>
        {problem === "network" ? (
          <button className="btn secondary" onClick={() => setTries((n) => n + 1)}>
            Try again
          </button>
        ) : (
          <p className="muted small">You can still download the file or read its text.</p>
        )}
      </div>
    );
  }

  return (
    <div className="pdf-view" data-testid="pdf-view">
      <div className="pdf-bar">
        <form
          className="row tight"
          onSubmit={(e) => {
            e.preventDefault();
            view.current?.goTo(Number(here) || 1);
          }}
        >
          <label className="small muted" htmlFor="pdf-page">
            Page
          </label>
          <input id="pdf-page" className="pdf-num" inputMode="numeric" value={here} onChange={(e) => setHere(e.target.value)} />
          <span className="small muted">of {ready || "..."}</span>
        </form>
        <span className="spacer" />
        <button className="icon-btn" onClick={() => zoomTo(zoom - ZOOM_STEP)} disabled={!ready || zoom <= MIN_ZOOM} aria-label="Zoom out">
          <ZoomOut size={16} />
        </button>
        <span className="small muted pdf-zoom">{Math.round(zoom * PERCENT)}%</span>
        <button className="icon-btn" onClick={() => zoomTo(zoom + ZOOM_STEP)} disabled={!ready || zoom >= MAX_ZOOM} aria-label="Zoom in">
          <ZoomIn size={16} />
        </button>
        <button className={`icon-btn ${finding ? "on" : ""}`} onClick={() => setFinding((f) => !f)} disabled={!ready} aria-label="Find in this file">
          <Search size={16} />
        </button>
      </div>
      {finding && <FindBar view={view.current} onClose={() => setFinding(false)} />}
      {note && <div className="alert info pdf-note">{note}</div>}
      {!ready && (
        <div className="step-line pdf-note">
          <span className="spin" /> Opening the file...
        </div>
      )}
      <div className="pdf-scroll" ref={box} tabIndex={0} aria-label="Pages" onScroll={() => setHere(String(view.current?.pageNow() ?? 1))} />
    </div>
  );
}

/** Find words in a file, and step through the places. */
export function FindBar({ view, onClose }: { view: Pick<PageFile, "find" | "step" | "place"> | null; onClose: () => void }) {
  const [words, setWords] = useState("");
  const [asked, setAsked] = useState("");
  const [hits, setHits] = useState<number | null>(null);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (!view) return;
    if (words === asked && hits) return setAt(view.step(1));
    setBusy(true);
    const n = await view.find(words).catch(() => 0);
    setAsked(words);
    setHits(n);
    setAt(view.place);
    setBusy(false);
  }

  const move = (by: 1 | -1) => view && setAt(view.step(by));
  return (
    <form className="pdf-bar" onSubmit={go} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <input autoFocus className="grow" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Find in this file" aria-label="Find in this file" />
      <span className="small muted" aria-live="polite">
        {busy ? "Looking..." : hits === null ? "" : hits ? `${at + 1} of ${hits}` : "Not found"}
      </span>
      <button type="button" className="icon-btn" disabled={!hits} onClick={() => move(-1)} aria-label="Previous match">
        <ChevronUp size={16} />
      </button>
      <button type="button" className="icon-btn" disabled={!hits} onClick={() => move(1)} aria-label="Next match">
        <ChevronDown size={16} />
      </button>
      <button type="button" className="icon-btn" onClick={onClose} aria-label="Close find">
        <X size={16} />
      </button>
    </form>
  );
}

const spread = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

/** Zoom with two fingers, or with Ctrl and the mouse wheel. */
function usePinch(box: React.RefObject<HTMLDivElement | null>, zoom: number, zoomTo: (z: number) => void) {
  const now = useRef({ zoom, zoomTo });
  useEffect(() => {
    now.current = { zoom, zoomTo };
  });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const pinch = { from: 0, to: 0 };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      now.current.zoomTo(now.current.zoom - Math.sign(e.deltaY) * WHEEL_STEP);
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length === 2) pinch.from = pinch.to = spread(e.touches);
    };
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinch.from) return;
      e.preventDefault();
      pinch.to = spread(e.touches);
    };
    const end = () => {
      if (pinch.from && pinch.to !== pinch.from) now.current.zoomTo((now.current.zoom * pinch.to) / pinch.from);
      pinch.from = 0;
    };
    // Not passive, so the page itself does not zoom.
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
    };
  }, [box]);
}
