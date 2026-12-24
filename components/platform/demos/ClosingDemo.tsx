"use client";

import { ListChecks } from "lucide-react";
import { useState } from "react";
import { Source, type Quote } from "@/components/home/demos/Source";

const STATES = ["Open", "Requested", "Received", "Done"];
const ITEMS: { what: string; who: string; start: number; source: Quote }[] = [
  { what: "Landlord’s consent", who: "Seller", start: 1, source: { file: "Purchase agreement", page: 31, before: "7.2(c)", quote: "Seller shall deliver the written consent of the landlord of the Harbor St premises." } },
  { what: "Officer’s certificate", who: "Seller", start: 2, source: { file: "Purchase agreement", page: 32, before: "7.2(e)", quote: "a certificate signed by an officer of Seller, dated the Closing Date" } },
  { what: "Escrow deposit", who: "Buyer", start: 0, source: { file: "Purchase agreement", page: 9, before: "2.4", quote: "At Closing, Buyer shall deposit $250,000 with the Escrow Agent." } },
  { what: "Board approval", who: "Buyer", start: 3, source: { file: "Purchase agreement", page: 33, before: "7.3(a)", quote: "resolutions of Buyer’s board approving this Agreement" } },
];

/** What a purchase agreement needs before closing. Pick an item to see its section, then move it along. */
export function ClosingDemo() {
  const [at, setAt] = useState(0);
  const [state, setState] = useState(ITEMS.map((i) => i.start));
  const done = state.filter((s) => s === 3).length;
  return (
    <div className="w-win l-demo" role="group" aria-label="Example closing checklist for a made-up deal">
      <div className="a-bar"><ListChecks size={16} aria-hidden /><b>Closing: Orbit</b><span>{done} of {ITEMS.length} done</span></div>
      <div className="l-bar" aria-hidden="true"><i style={{ transform: `scaleX(${done / ITEMS.length})` }} /></div>
      <div className="i-split">
        <div className="i-rows i-miss">
          {ITEMS.map((x, i) => <button key={x.what} type="button" aria-pressed={i === at} onClick={() => setAt(i)}><b>{x.what}<small>{x.who}</small></b><i data-state={state[i]}>{STATES[state[i]]}</i></button>)}
        </div>
        <div className="i-source j-side" aria-live="polite">
          <Source {...ITEMS[at].source} />
          <div className="l-states" role="group" aria-label={`Status of ${ITEMS[at].what}`}>
            {STATES.map((s, i) => <button key={s} type="button" aria-pressed={state[at] === i} onClick={() => setState(state.map((v, k) => (k === at ? i : v)))}>{s}</button>)}
          </div>
        </div>
      </div>
    </div>
  );
}
