"use client";

import { FileSearch, Mail } from "lucide-react";
import { useState } from "react";

const RECORDS = [
  { what: "Ambulance bill", from: "Harbor Ambulance", why: "The ER chart says “Arrived by ambulance.” There’s no bill from them.", ask: "the bill for your service on March 2" },
  { what: "Therapy notes", from: "Bayside Therapy", why: "The clinic chart says therapy gave partial relief. No visits are on file.", ask: "all visit notes and bills from April 20 to July 8" },
  { what: "MRI pages 4 and 5", from: "Coast Imaging", why: "The report jumps from page 3 to page 6.", ask: "a full copy of the MRI report dated April 28" },
];
const STATES = ["Missing", "Letter drafted", "Sent", "Received"];
const NEXT = ["Draft the letter", "Mark as sent", "Records arrived"];

/** Records the file points to but doesn't hold. Draft a letter, say it went out, then mark what came back. */
export function RequestDemo() {
  const [at, setAt] = useState(0);
  const [state, setState] = useState([0, 0, 0]);
  const r = RECORDS[at];
  const now = state[at];
  const step = (to: number) => setState(state.map((s, i) => (i === at ? to : s)));
  return (
    <div className="w-win j-demo" role="group" aria-label="Example list of missing records for a made-up client">
      <div className="a-bar"><FileSearch size={16} aria-hidden /><b>What’s missing: Reyes</b><span>{state.filter((s) => s < 3).length} open</span></div>
      <div className="i-split">
        <div className="i-rows i-miss">
          {RECORDS.map((x, i) => <button key={x.what} type="button" aria-pressed={i === at} onClick={() => setAt(i)}><b>{x.what}</b><i data-state={state[i]}>{STATES[state[i]]}</i></button>)}
        </div>
        <div className="i-source j-side" aria-live="polite">
          {now === 0 ? <p key={`why-${at}`} className="j-why"><b>Why it’s on the list</b>{r.why}</p> : (
            <div key={`letter-${at}`} className="j-letter"><span><Mail size={14} aria-hidden /> To {r.from}</span><p>Please send us {r.ask}. A signed authorization is enclosed.</p>{now === 2 && <em>Reply due in 30 days</em>}{now === 3 && <em>Added to the file</em>}</div>
          )}
          <div className="x-do">
            {now < 3 && <button type="button" className="x-ok j-next" onClick={() => step(now + 1)}>{NEXT[now]}</button>}
            {now > 0 && <button type="button" onClick={() => step(now - 1)}>Undo</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
