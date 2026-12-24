"use client";

import { useState } from "react";
import { Source, type Quote } from "./Source";

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

type Visit = { when: string; what: string; cost: number; source: Quote };

const VISITS: Visit[] = [
  { when: "Mar 2", what: "Emergency room", cost: 4180, source: { file: "ER records", page: 2, before: "Arrived by ambulance.", quote: "Reports low back pain, 7 out of 10, since the collision." } },
  { when: "Apr 19", what: "Orthopedics", cost: 420, source: { file: "Clinic chart", page: 5, quote: "Pain now radiates down the left leg.", after: "MRI ordered." } },
  { when: "Apr 28", what: "MRI", cost: 2150, source: { file: "MRI report", page: 1, quote: "Disc herniation at L4-L5.", after: "No fracture." } },
  { when: "Jul 8", what: "Steroid injection", cost: 3400, source: { file: "Clinic chart", page: 11, before: "Therapy gave partial relief.", quote: "Steroid injection performed at L4-L5." } },
];
const TOTAL = VISITS.reduce((sum, v) => sum + v.cost, 0);
/** Records the file mentions but doesn't hold, with the words that gave each one away. */
const MISSING: { what: string; state: string; source: Quote }[] = [
  { what: "Ambulance bill", state: "Letter drafted", source: { file: "ER records", page: 2, quote: "Arrived by ambulance.", after: "Reports low back pain." } },
  { what: "Therapy notes", state: "Letter sent", source: { file: "Clinic chart", page: 11, quote: "Therapy gave partial relief.", after: "Steroid injection performed." } },
];
const TABS = ["Timeline", "Missing records", "Demand letter"];

/** One made-up injury case, from the timeline to the letter. Every fact opens the record it came from. */
export function InjuryDemo() {
  const [tab, setTab] = useState(0);
  const [at, setAt] = useState(0);
  const [gap, setGap] = useState(0);
  const cite = (i: number) => <button type="button" className="i-cite" aria-pressed={i === at} aria-label={`Source ${i + 1}`} onClick={() => setAt(i)}>{i + 1}</button>;
  const views = [
    <div className="i-rows" key="time">
      {VISITS.map((v, i) => <button key={v.when} type="button" aria-pressed={i === at} onClick={() => setAt(i)}><span>{v.when}</span><b>{v.what}</b><span>{usd(v.cost)}</span></button>)}
      <p><b>Total billed</b><b>{usd(TOTAL)}</b></p>
    </div>,
    <div className="i-rows i-miss" key="miss">
      {MISSING.map((m, i) => <button key={m.what} type="button" aria-pressed={i === gap} onClick={() => setGap(i)}><b>{m.what}</b><i>{m.state}</i></button>)}
    </div>,
    <p className="i-letter" key="letter">
      Ms. Reyes went to the emergency room with back pain she rated 7 out of 10 {cite(0)}. By April it had spread down her left leg {cite(1)}, and an MRI showed a disc herniation {cite(2)}. She needed a steroid injection {cite(3)}. Her treatment to date comes to {usd(TOTAL)}.
    </p>,
  ];
  return (
    <div className="w-win i-demo" role="group" aria-label="Example injury case with a made-up client">
      <div className="i-tabs">
        {TABS.map((t, i) => <button key={t} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>{t}</button>)}
      </div>
      <div className="i-split">
        <div className="i-view" key={tab}>{views[tab]}</div>
        <div className="i-source" aria-live="polite"><Source {...(tab === 1 ? MISSING[gap] : VISITS[at]).source} /></div>
      </div>
    </div>
  );
}
