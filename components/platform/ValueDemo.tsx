"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Row, Sample } from "./samples";
import "./value.css";

/** How long each line of the page is, in percent. A 0 is where the next found passage goes. */
const PAGE = [88, 70, 0, 94, 58, 0, 90, 76, 0, 64];
const SHEET = [78, 60, 68, 0, 88, 72, 94, 64, 82, 50];

const Found = ({ row, n }: { row: Row; n: number }) => (
  <p className="w-seen" data-n={n} style={{ "--n": n } as CSSProperties}><i>{n}</i><mark>{row.seen}</mark></p>
);

function Sheet({ rows, first = 1, name, lines }: { rows: Row[]; first?: number; name?: string; lines: number[] }) {
  let at = 0;
  return (
    <div className="w-sheet" style={{ "--n": first } as CSSProperties}>
      {name && <b>{name}</b>}
      {lines.map((w, i) => (w ? <u key={i} style={{ width: `${w}%` }} aria-hidden="true" /> : <Found key={i} row={rows[at]} n={first + at++} />))}
      <span className="w-scan" aria-hidden="true" />
    </div>
  );
}

/** One job as a picture: the document, the passages Whitlock finds, and what they mean. The numbers match the two sides. */
export function ValueDemo({ sample }: { sample: Sample }) {
  const box = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);
  const [waiting, setWaiting] = useState(false);

  // Further down a page, it waits until someone can see it.
  useEffect(() => {
    const el = box.current;
    if (!el || el.getBoundingClientRect().top < window.innerHeight * 0.8) return;
    setWaiting(true);
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      setWaiting(false);
      seen.disconnect();
    }, { threshold: 0.3 });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  const { from, size, docs, to, rows } = sample;
  return (
    <div className="w-demo" ref={box} data-waiting={waiting || undefined}>
      <div className="w-in" key={`in ${run}`}>
        <h3><span>{size}</span>{from}</h3>
        <div className={docs ? "w-many" : "w-one"}>
          {docs ? docs.map((d, i) => <Sheet key={d} name={d} rows={[rows[i]]} first={i + 1} lines={SHEET} />) : <Sheet rows={rows} lines={PAGE} />}
        </div>
      </div>
      <div className="w-out" key={`out ${run}`}>
        <h3><span>What you get</span>{to}</h3>
        <ol>
          {rows.map((r, i) => (
            <li key={r.says} style={{ "--n": i + 1 } as CSSProperties}>
              <i aria-hidden="true">{i + 1}</i>
              <div>
                <p>{r.lead && <span>{r.lead}</span>}{r.says}</p>
                {r.fix && <p className="w-fix"><ArrowRight size={18} aria-label="Suggested change:" />{r.fix}</p>}
              </div>
              {r.mark && <em data-tone={r.mark.tone}>{r.mark.text}</em>}
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => setRun(run + 1)}><RotateCcw size={16} aria-hidden />Replay</button>
      </div>
    </div>
  );
}

/** Pick one of several jobs, and see it as a picture. */
export function ValuePicker({ items, label }: { items: { name: string; sample: Sample }[]; label: string }) {
  const [at, setAt] = useState(0);
  return (
    <>
      <div className="q-pick" role="group" aria-label={label}>
        {items.map((j, i) => <button key={j.name} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{j.name}</button>)}
      </div>
      <ValueDemo key={at} sample={items[at].sample} />
    </>
  );
}
