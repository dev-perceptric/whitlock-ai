"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Row, Sample } from "./samples";
import "./value.css";

/** How long each line of the page is, in percent. A 0 is where the next found passage goes. */
const PAGE = [88, 70, 0, 94, 58, 0, 90, 76, 0, 64];
const SHEET = [78, 60, 68, 0, 88, 72, 94, 64, 82, 50];

/** Which of the three it is, for the timing in value.css. */
const at = (n: number) => ({ "--n": n }) as CSSProperties;

const Found = ({ row, n }: { row: Row; n: number }) => (
  <p className="w-seen" data-n={n} style={at(n)}><i>{n}</i><mark>{row.seen}</mark></p>
);

function Sheet({ rows, first = 1, name, lines }: { rows: Row[]; first?: number; name?: string; lines: number[] }) {
  let next = 0;
  return (
    <div className="w-sheet" style={at(first)}>
      {name && <b>{name}</b>}
      {lines.map((w, i) => (w ? <u key={i} style={{ width: `${w}%` }} aria-hidden="true" /> : <Found key={i} row={rows[next]} n={first + next++} />))}
      <span className="w-scan" aria-hidden="true" />
    </div>
  );
}

/** The result as a table, for the same questions asked of several documents. */
const Answers = ({ heads, rows }: { heads: string[]; rows: Row[] }) => (
  <table>
    <thead><tr><th scope="col"><span className="f-hidden">Document</span></th>{heads.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
    <tbody>
      {rows.map((r, i) => (
        <tr key={r.says} style={at(i + 1)}>
          <th scope="row"><i aria-hidden="true">{i + 1}</i>{r.says}</th>
          {r.cells?.map((c, k) => <td key={heads[k]}>{k === r.odd ? <mark>{c}</mark> : c}</td>)}
        </tr>
      ))}
    </tbody>
  </table>
);

/** The result as a finished page. Each sentence carries the number of the passage behind it. */
const Paper = ({ title, court, rows }: { title: string; court?: boolean; rows: Row[] }) => (
  <div className="w-paper" data-court={court || undefined}>
    <b>{title}</b>
    <u style={{ width: "92%" }} aria-hidden="true" />
    {rows.map((r, i) => (
      <div key={r.says} style={at(i + 1)}>
        <p>{r.says} <i aria-hidden="true">{i + 1}</i></p>
        <u style={{ width: `${[96, 88, 93][i]}%` }} aria-hidden="true" />
        <u style={{ width: `${[64, 72, 48][i]}%` }} aria-hidden="true" />
      </div>
    ))}
  </div>
);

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

  const { from, size, docs, to, toLabel = "What you get", rows, heads, paper, total } = sample;
  return (
    <div className="w-demo" ref={box} data-waiting={waiting || undefined}>
      <div className="w-in" key={`in ${run}`}>
        <h3><span>{size}</span>{from}</h3>
        <div className={docs ? "w-many" : "w-one"}>
          {docs ? docs.map((d, i) => <Sheet key={d} name={d} rows={[rows[i]]} first={i + 1} lines={SHEET} />) : <Sheet rows={rows} lines={PAGE} />}
        </div>
      </div>
      <div className="w-out" key={`out ${run}`}>
        <h3><span>{toLabel}</span>{to}</h3>
        {heads ? <Answers heads={heads} rows={rows} /> : paper ? <Paper {...paper} rows={rows} /> : (
          <ol>
            {rows.map((r, i) => (
              <li key={r.says} style={at(i + 1)}>
                <i aria-hidden="true">{i + 1}</i>
                <div>
                  <p>{r.lead && <span>{r.lead}</span>}{r.says}</p>
                  {r.fix && <p className="w-fix"><ArrowRight size={18} aria-label="Suggested change:" />{r.fix}</p>}
                </div>
                {r.mark && <em data-tone={r.mark.tone}>{r.mark.text}</em>}
              </li>
            ))}
          </ol>
        )}
        {total && <p className="w-total" style={at(4)}><span>Total billed</span>{total}</p>}
        <button type="button" onClick={() => setRun(run + 1)}><RotateCcw size={16} aria-hidden />Replay</button>
      </div>
    </div>
  );
}

export type Pick = { name: string; sample: Sample; /** A sentence under the picture, and where to read more. */ text?: string; href?: string };

/** Pick one of several jobs, and see it as a picture. */
export function ValuePicker({ items, label }: { items: Pick[]; label: string }) {
  const [on, setOn] = useState(0);
  const { sample, text, href, name } = items[on];
  // Six fit in one row and eight in two, so no button is left on a row of its own.
  const inRow = { 6: 6, 8: 4 }[items.length];
  return (
    <>
      <div className="q-pick" role="group" aria-label={label} data-even={inRow} style={{ "--in-row": inRow } as CSSProperties}>
        {items.map((j, i) => <button key={j.name} type="button" aria-pressed={i === on} onClick={() => setOn(i)}>{j.name}</button>)}
      </div>
      <ValueDemo key={on} sample={sample} />
      {text && href && <p className="w-about">{text} <Link href={href}>Learn more<span className="f-hidden"> about {name.toLowerCase()}</span></Link></p>}
    </>
  );
}
