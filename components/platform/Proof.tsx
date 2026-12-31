"use client";

import { Check, FileText, Lock, Mail, Paperclip, Pause, Play, SearchX } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { useSeen } from "@/components/home/useSeen";
import { PROOFS, type Proof as ProofData, type ProofDoc, type ProofItem, type ProofName } from "./proofs";
import "./proof.css";

/** How long each point stays lit before the next one. */
const STAY = 2600;
const PARTS = /\{(\d)([|+-])([^}]*)\}/g;

/** A line of a document, with the words behind each point marked. `n` is the point someone is looking at. */
function words(line: string, n: number): ReactNode[] {
  const out: ReactNode[] = [];
  let end = 0;
  for (const m of line.matchAll(PARTS)) {
    const on = Number(m[1]) === n || undefined;
    out.push(<Fragment key={`t${end}`}>{line.slice(end, m.index)}</Fragment>);
    if (m[2] === "-") out.push(<del key={m.index} data-on={on}>{m[3]}</del>);
    else if (m[2] === "+") out.push(<ins key={m.index} data-on={on}>{m[3]}</ins>);
    else out.push(<mark key={m.index} data-on={on}>{on && <i aria-hidden="true">{n}</i>}{m[3]}</mark>);
    end = m.index + m[0].length;
  }
  out.push(<Fragment key="end">{line.slice(end)}</Fragment>);
  return out;
}

const Icon = ({ look }: { look?: ProofDoc["look"] }) => (look === "email" ? <Mail size={14} aria-hidden /> : look === "closed" ? <Lock size={14} aria-hidden /> : <FileText size={14} aria-hidden />);

/** One page of a document. Gray bars stand for the text around the passage that matters. */
export function Page({ doc, n, notes = [] }: { doc: ProofDoc; n: number; /** What was looked for and not found. Every note keeps its space, so the page never changes height. */ notes?: { text: string; on: boolean }[] }) {
  if (doc.look === "closed") {
    return <div className="w-paper w-closed"><Lock size={26} strokeWidth={1.5} aria-hidden /><b>{doc.lines[0]}</b><p>{doc.lines[1]}</p></div>;
  }
  if (doc.look === "court") {
    return <div className="w-paper w-court"><div>{doc.lines.map((l, i) => <span key={i}>{words(l, n)}</span>)}</div></div>;
  }
  const mail = doc.look === "email";
  return (
    <div className="w-paper">
      {!mail && <u aria-hidden="true"><s /><s /></u>}
      {doc.head && <b className="w-head">{doc.head}</b>}
      {doc.lines.map((l) => <p key={l} className={mail && /\.\w{3}\}$/.test(l) ? "w-clip" : undefined}>{mail && /\.\w{3}\}$/.test(l) && <Paperclip size={14} aria-hidden />}{words(l, n)}</p>)}
      <u aria-hidden="true"><s /><s /><s /></u>
      {notes.length > 0 && <div className="w-notes">{notes.map((t) => <p key={t.text} className="w-none" data-on={t.on || undefined}><SearchX size={15} aria-hidden />{t.text}</p>)}</div>}
    </div>
  );
}

const markOf = (item: ProofItem, i: number) => item.mark ?? i + 1;
const marked = (proof: ProofData, item: ProofItem, i: number) => proof.docs[item.doc ?? 0].lines.some((l) => new RegExp(`\\{${markOf(item, i)}[|+-]`).test(l));

/** What Whitlock found on the left, and the page it came from on the right. Each point opens its passage. */
export function Proof({ name }: { name: ProofName }) {
  const proof: ProofData = PROOFS[name];
  const { items, docs, view = "rows" } = proof;
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box, 0.5);
  const [on, setOn] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
  }, []);
  useEffect(() => {
    if (!playing || !seen) return;
    const next = setTimeout(() => setOn((on + 1) % items.length), STAY);
    return () => clearTimeout(next);
  }, [playing, seen, on, items.length]);

  const pick = (i: number) => {
    setOn(i);
    setPlaying(false);
  };
  const open = items[on].doc ?? 0;

  return (
    <div className="w-frame" ref={box}>
      <div className="w-app" role="group" aria-label={proof.shows}>
        <div className="w-found" data-view={view}>
          <p className="w-bar"><b>{proof.title}</b></p>
          {proof.ask && <p className="w-ask">{proof.ask}</p>}
          <ul>
            {items.map((item, i) => (
              <li key={i}>
                <button type="button" aria-pressed={i === on} onClick={() => pick(i)}>
                  <span><b>{item.say}</b>{item.sub && <small>{item.sub}</small>}</span>
                  {item.end && <em data-tone={item.tone}>{item.end}</em>}
                  {marked(proof, item, i) && <i aria-hidden="true">{markOf(item, i)}</i>}
                </button>
              </li>
            ))}
          </ul>
          {proof.done && <p className="w-done"><Check size={14} aria-hidden />{proof.done}</p>}
        </div>
        <div className="w-docs">
          {/* The pages share one space, so the window keeps its size when another page opens. */}
          {docs.map((doc, i) => (
            <div key={i} data-on={i === open || undefined}>
              <p className="w-bar"><Icon look={doc.look} /><b>{doc.file}</b><span>{doc.where}</span></p>
              <Page doc={doc} n={i === open ? markOf(items[on], on) : 0} notes={items.flatMap((item, at) => (item.none && (item.doc ?? 0) === i ? [{ text: item.none, on: at === on }] : []))} />
            </div>
          ))}
        </div>
      </div>
      <button type="button" className="w-hold" onClick={() => setPlaying(!playing)} aria-label={`${playing ? "Pause" : "Play"} the ${proof.title.toLowerCase()} example`}>
        {playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
      </button>
    </div>
  );
}
