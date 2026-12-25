"use client";

import { FileText } from "lucide-react";
import { useState } from "react";

type Line = { no: string; text: string };
/** `say` is the button's label. With `swap`, the text is new wording for the line, shown as an edit. */
type Next = { say: string; text: string; swap?: boolean };
export type Find = { title: string; tag?: string; at: string; /** Which page and line it comes from. */ on: [sheet: number, line: number]; why: string; next?: Next };
export type Reading = { name: string; label: string; sheets: { file: string; lines: Line[] }[]; finds: Find[] };

/** A result next to the document it came from. Pick a finding to see its lines, and what to do about it. */
export function ReadDemo({ doc }: { doc: Reading }) {
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState<number[]>([]);
  const f = doc.finds[at];
  const sheet = doc.sheets[f.on[0]];
  const shown = open.includes(at);
  return (
    <div className="w-win u-demo" role="group" aria-label={`Example: ${doc.name}`}>
      <div className="a-bar"><FileText size={16} aria-hidden /><b>{doc.name}</b><span>{doc.label}</span></div>
      <div className="u-split">
        <div className="u-finds">
          {doc.finds.map((x, i) => (
            <button key={x.title} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>
              <b>{x.title}</b>
              <span>{x.at}{x.tag && <i data-tag={x.tag}>{x.tag}</i>}</span>
            </button>
          ))}
        </div>
        <div className="u-side" aria-live="polite">
          <div className="u-sheet" key={`sheet-${f.on[0]}`}>
            <span>{sheet.file}</span>
            {sheet.lines.map((l, i) => {
              const hit = i === f.on[1];
              return (
                <p key={l.no} data-hit={hit || undefined}>
                  <i>{l.no}</i>
                  <span>{hit && shown && f.next?.swap ? <><del>{l.text}</del> <ins>{f.next.text}</ins></> : hit ? <mark key={at}>{l.text}</mark> : l.text}</span>
                </p>
              );
            })}
          </div>
          <div className="u-why" key={`why-${at}`}>
            <p>{f.why}</p>
            {f.next && !shown && <button type="button" className="u-next" onClick={() => setOpen([...open, at])}>{f.next.say}</button>}
            {f.next && shown && !f.next.swap && <p className="u-more">{f.next.text}</p>}
            {f.next && shown && f.next.swap && <p className="u-more">The suggested wording is shown in the text above.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
