"use client";

import { Bell, CalendarDays } from "lucide-react";
import { useState } from "react";
import { Source, type Quote } from "@/components/home/demos/Source";

const DATES: { lease: string; what: string; left: number; source: Quote }[] = [
  { lease: "88 Mill Rd", what: "Renewal notice due", left: 24, source: { file: "88 Mill Rd lease", page: 6, before: "4.1", quote: "Tenant may renew by written notice at least nine months before the Expiration Date." } },
  { lease: "7 Station Sq", what: "Rent increase", left: 61, source: { file: "7 Station Sq lease", page: 3, before: "3.2", quote: "Base Rent increases by three percent on each anniversary." } },
  { lease: "Unit 4, Dock Ln", what: "Insurance certificate due", left: 88, source: { file: "Dock Ln lease", page: 19, before: "11.4", quote: "Tenant shall deliver a renewed certificate each year." } },
];
const WINDOW = 90;

/** Key dates from tracked leases. Each has its clause, and can be marked done or put off for a week. */
export function DatesDemo() {
  const [at, setAt] = useState(0);
  const [state, setState] = useState<("done" | "later" | null)[]>([null, null, null]);
  const set = (v: "done" | "later") => setState(state.map((s, i) => (i === at ? (s === v ? null : v) : s)));
  return (
    <div className="w-win e-demo" role="group" aria-label="Example key dates from three leases">
      <div className="a-bar"><CalendarDays size={16} aria-hidden /><b>Key dates</b><span>Next 90 days</span></div>
      <div className="i-split">
        <div>
          {DATES.map((d, i) => (
            <button key={d.lease} type="button" className="e-row" aria-pressed={i === at} data-state={state[i] ?? undefined} onClick={() => setAt(i)}>
              <span><b>{d.what}</b>{d.lease}</span>
              <em>{state[i] === "done" ? "Complete" : state[i] === "later" ? <><Bell size={14} aria-hidden /> In a week</> : `${d.left} days`}</em>
              <i aria-hidden="true"><u style={{ transform: `scaleX(${state[i] === "done" ? 1 : 1 - d.left / WINDOW})` }} /></i>
            </button>
          ))}
        </div>
        <div className="i-source j-side" aria-live="polite">
          <Source {...DATES[at].source} />
          <div className="x-do">
            <button type="button" className="x-ok e-done" aria-pressed={state[at] === "done"} onClick={() => set("done")}>Mark as complete</button>
            <button type="button" className="x-flag e-later" aria-pressed={state[at] === "later"} onClick={() => set("later")}>Remind me in a week</button>
          </div>
        </div>
      </div>
    </div>
  );
}
