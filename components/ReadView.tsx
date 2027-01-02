"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AArrowDown, AArrowUp, FileText, PencilLine, Search, TableOfContents } from "lucide-react";
import { api } from "@/lib/client";
import { findQuote, findWords, type Mark } from "@/lib/read-find";
import type { Reading } from "@/lib/reading";
import { mayLeave, useUnsaved } from "@/lib/unsaved";
import type { Block } from "@/lib/word-text";
import { FindBar } from "./PageView";
import { ReadBlock, type Shown } from "./ReadBlock";
import { useTyping, type Spot } from "./useTyping";

const SIZES = [14, 15.5, 17, 19, 22];
const START_SIZE = 1;
const SIZE_KEY = "whitlock-read-size";
/** How far below the top a line can be and still count as the one being read. */
const TOP_ROOM = 90;
const WIDE = 860;

type Props = {
  documentId: string;
  vaultId: string;
  /** An older version to show, or null for the current one. */
  old?: number | null;
  /** Changes when the file does, so it is read again. */
  current?: number;
  page: number | null;
  quote: string;
  startEditing?: boolean;
  onSaved?: () => void;
};

type Group = { table: number | null; blocks: Block[] };
/** Blocks in order, with each table's blocks kept together. */
const groupsOf = (blocks: Block[]) =>
  blocks.reduce<Group[]>((out, b) => {
    const table = b.cell?.table ?? null;
    const last = out.at(-1);
    if (last && last.table === table) last.blocks.push(b);
    else out.push({ table, blocks: [b] });
    return out;
  }, []);

const rowsOf = (blocks: Block[]) => Array.from(Map.groupBy(blocks, (b) => b.cell?.row ?? 0).values(), (row) => Array.from(Map.groupBy(row, (b) => b.cell?.col ?? 0).values()));

function noteFor(quote: string, hit: { whole: boolean } | null): string {
  if (!quote.trim() || hit?.whole) return "";
  return hit ? "Only the start of the quote was found. Please check the words around it." : "The quote could not be found in this file's text.";
}

/** A file laid out for reading, with an outline, find and text size. Word files can be edited in place. */
export function ReadView({ documentId, vaultId, old = null, current, page, quote, startEditing = false, onSaved }: Props) {
  const router = useRouter();
  const scroll = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<Reading | null>(null);
  const [error, setError] = useState("");
  const [tries, setTries] = useState(0);
  const [size, setSize] = useState(START_SIZE);
  const [outline, setOutline] = useState<boolean | null>(null);
  const [wide, setWide] = useState(false);
  const [finding, setFinding] = useState(false);
  const [hits, setHits] = useState<{ places: Mark[][]; at: number } | null>(null);
  const [here, setHere] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState("");
  const [saved, setSaved] = useState<{ from: number; to: number } | null>(null);
  const wantsEdit = useRef(startEditing);

  const blocks = useMemo(() => data?.blocks ?? [], [data]);
  const groups = useMemo(() => groupsOf(blocks), [blocks]);
  const parts = useMemo(() => blocks.flatMap((b, k) => (b.title ? [{ k, i: b.i, label: b.label, title: b.title, level: b.level || b.section.split(".").length }] : [])), [blocks]);
  const cited = useMemo(() => findQuote(blocks, quote, page), [blocks, quote, page]);
  const typing = useTyping(blocks);
  const { clear } = typing;
  useUnsaved(editing && typing.count > 0);

  useEffect(() => {
    const kept = Number(localStorage.getItem(SIZE_KEY));
    if (localStorage.getItem(SIZE_KEY) && SIZES[kept]) setSize(kept);
  }, []);

  useEffect(() => {
    let live = true;
    setError("");
    api<Reading>(`/api/documents/${documentId}/read${old === null ? "" : `?v=${old}`}`)
      .then((r) => {
        if (!live) return;
        setData(r);
        setHits(null);
        if (wantsEdit.current && r.edit === "text") setEditing(true);
        wantsEdit.current = false;
      })
      .catch((e) => live && setError((e as Error).message));
    return () => {
      live = false;
    };
  }, [documentId, old, current, tries]);

  useEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const sizes = new ResizeObserver(() => setWide(el.parentElement!.clientWidth >= WIDE));
    sizes.observe(el.parentElement!);
    return () => sizes.disconnect();
  }, [data]);

  const goTo = (selector: string, block: ScrollLogicalPosition = "start") => scroll.current?.querySelector(selector)?.scrollIntoView({ block });

  // Open at the cited words, or at the cited page when there are none.
  useEffect(() => {
    if (!blocks.length) return;
    const first = cited ? cited.marks[0].block : page ? blocks.findIndex((b) => b.page >= page && b.text.trim()) : -1;
    if (first >= 0) goTo(`[data-block="${blocks[first].i}"]${cited ? " mark" : ""}`, cited ? "center" : "start");
  }, [blocks, cited, page]);

  useEffect(() => {
    if (hits?.places.length) goTo("mark.on", "center");
  }, [hits]);

  const marks = useMemo(() => {
    const all = new Map<number, Shown[]>();
    const add = (m: Mark, on: boolean) => all.set(m.block, [...(all.get(m.block) ?? []), { start: m.start, end: m.end, on }]);
    if (hits?.places.length) hits.places.forEach((p, k) => p.forEach((m) => add(m, k === hits.at)));
    else cited?.marks.forEach((m) => add(m, false));
    return new Map(Array.from(all, ([k, list]) => [blocks[k]?.i, list]));
  }, [hits, cited, blocks]);

  const found = useRef({ places: [] as Mark[][], at: 0 });
  const finder = useMemo(() => {
    const show = (places: Mark[][], at: number) => {
      found.current = { places, at };
      setHits({ places, at });
      return at;
    };
    return {
      get place() {
        return found.current.at;
      },
      find: async (words: string) => {
        const places = findWords(blocks, words);
        show(places, 0);
        return places.length;
      },
      step: (by: 1 | -1) => {
        const { places, at } = found.current;
        return places.length ? show(places, (at + by + places.length) % places.length) : 0;
      },
    };
  }, [blocks]);

  function onScroll() {
    const el = scroll.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + TOP_ROOM;
    const now = parts.findLast((p) => (el.querySelector(`[data-block="${p.i}"]`)?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY) <= top);
    setHere(now?.i ?? null);
  }

  function resize(by: 1 | -1) {
    const next = Math.min(SIZES.length - 1, Math.max(0, size + by));
    setSize(next);
    localStorage.setItem(SIZE_KEY, String(next));
  }

  /** The arrow keys move the cursor into the next paragraph, new ones included. */
  function move(spot: Spot, by: 1 | -1) {
    const spots = blocks.filter((b) => b.i >= 0).flatMap((b): { spot: Spot; text: string }[] => {
      const now = typing.edits.texts[b.i];
      const own = now !== null && (now ?? b.text).trim() ? [{ spot: { i: b.i }, text: now ?? b.text }] : [];
      return [...own, ...(typing.edits.added[b.i] ?? []).map((n) => ({ spot: { i: b.i, id: n.id }, text: n.text }))];
    });
    const to = spots[spots.findIndex((s) => s.spot.i === spot.i && s.spot.id === spot.id) + by];
    if (to) typing.setAt({ spot: to.spot, caret: by > 0 ? 0 : to.text.length });
  }

  function startTyping() {
    setSaved(null);
    setHits(null);
    setFinding(false);
    setEditing(true);
  }

  async function stop() {
    if (typing.count && !(await mayLeave())) return;
    clear();
    setError("");
    setEditing(false);
  }

  async function save() {
    if (!data) return;
    setBusy("save");
    setError("");
    try {
      const r = await api<{ version: number }>(`/api/documents/${documentId}/edit`, { body: { version: data.version, typed: typing.typed, added: typing.added } });
      setSaved({ from: data.version, to: r.version });
      clear();
      setEditing(false);
      setTries((n) => n + 1);
      onSaved?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function copy() {
    setBusy("copy");
    setError("");
    try {
      const r = await api<{ documentId: string; vaultId: string }>(`/api/documents/${documentId}/word-copy`, { body: {} });
      router.push(`/vault/${r.vaultId}/documents/${r.documentId}?edit=1`);
    } catch (err) {
      setError((err as Error).message);
      setBusy("");
    }
  }

  if (!data) {
    return (
      <div className="read-wait">
        {error ? (
          <>
            <div className="alert error">{error}</div>
            <button className="btn secondary" onClick={() => setTries((n) => n + 1)}>
              Try again
            </button>
          </>
        ) : (
          <div className="step-line">
            <span className="spin" /> Opening document...
          </div>
        )}
      </div>
    );
  }

  const showOutline = parts.length > 1 && (outline ?? wide);
  const now = parts.find((p) => p.i === here);
  const note = noteFor(quote, cited);
  const draw = (b: Block) => <ReadBlock key={b.i} block={b} marks={marks.get(b.i)} typing={editing ? typing : null} move={move} />;
  return (
    <div className="read-view" data-testid="read-view" style={{ "--read-size": `${SIZES[size]}px` } as React.CSSProperties}>
      <div className="pdf-bar">
        {parts.length > 1 && (
          <button type="button" className={`btn ghost sm read-where ${showOutline ? "on" : ""}`} aria-expanded={showOutline} onClick={() => setOutline(!showOutline)}>
            <TableOfContents size={16} /> <span className="ellipsis">{now ? [now.label, now.title].filter(Boolean).join(" ") : "Outline"}</span>
          </button>
        )}
        <span className="spacer" />
        <button type="button" className="icon-btn" onClick={() => resize(-1)} disabled={size === 0} aria-label="Smaller text" title="Smaller text">
          <AArrowDown size={17} />
        </button>
        <button type="button" className="icon-btn" onClick={() => resize(1)} disabled={size === SIZES.length - 1} aria-label="Larger text" title="Larger text">
          <AArrowUp size={17} />
        </button>
        {!editing && (
          <button type="button" className={`icon-btn ${finding ? "on" : ""}`} onClick={() => { setFinding(!finding); setHits(null); }} aria-label="Find in this file" title="Find in this file">
            <Search size={16} />
          </button>
        )}
        {!editing && data.edit === "text" && (
          <button type="button" className="btn secondary sm" onClick={startTyping}>
            <PencilLine size={14} /> Edit
          </button>
        )}
        {!editing && data.edit === "copy" && (
          <button type="button" className="btn secondary sm" onClick={copy} disabled={!!busy} title="Makes a Word file with the same words. The layout is not kept.">
            <FileText size={14} /> {busy ? "Making a copy..." : "Edit a Word copy"}
          </button>
        )}
      </div>
      {editing && (
        <div className="pdf-bar read-save" role="region" aria-label="Your edits">
          <span className="small" aria-live="polite">
            {typing.count ? `${typing.count} ${typing.count === 1 ? "paragraph" : "paragraphs"} changed` : "Click any text to edit it"}
          </span>
          <span className="spacer" />
          <button type="button" className="btn ghost sm" onClick={stop} disabled={!!busy}>
            Cancel
          </button>
          <button type="button" className="btn sm" onClick={save} disabled={!typing.count || !!busy} title="Keeps the version you opened, and tracks your changes in Word">
            {busy ? "Saving..." : "Save new version"}
          </button>
        </div>
      )}
      {finding && <FindBar view={finder} onClose={() => { setFinding(false); setHits(null); }} />}
      {error && <div className="alert error pdf-note" role="alert">{error}</div>}
      {saved && (
        <div className="alert info pdf-note" role="status">
          Saved as version {saved.to}. Your changes are tracked in the Word file. <Link href={`/vault/${vaultId}/documents/${documentId}/compare?from=${saved.from}&to=${saved.to}`}>See what changed</Link>
        </div>
      )}
      {note && <p className="small muted pdf-note" role="status">{note}</p>}
      <div className={`read-body ${wide ? "wide" : ""}`}>
        {showOutline && (
          <nav className="read-outline" aria-label="Outline">
            {parts.map((p) => (
              <button key={p.k} type="button" className={p.i === here ? "on" : ""} aria-current={p.i === here || undefined} style={{ "--deep": p.level - 1 } as React.CSSProperties} onClick={() => { goTo(`[data-block="${p.i}"]`); if (!wide) setOutline(false); }}>
                {p.label && <span className="muted">{p.label}</span>} {p.title}
              </button>
            ))}
          </nav>
        )}
        <div className="read-scroll" ref={scroll} tabIndex={0} aria-label="Document text" onScroll={onScroll}>
          <article className={`read-page ${editing ? "editing" : ""}`}>
            {!blocks.some((b) => b.text.trim()) && <p className="muted">There is no text in this file.</p>}
            {groups.map((g, k) =>
              g.table === null ? (
                g.blocks.map(draw)
              ) : (
                <div className="read-table" key={`t${k}`}>
                  <table>
                    <tbody>
                      {rowsOf(g.blocks).map((row, r) => (
                        <tr key={r}>
                          {row.map((cell, c) => (
                            <td key={c}>{cell.map(draw)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ),
            )}
          </article>
        </div>
      </div>
    </div>
  );
}
