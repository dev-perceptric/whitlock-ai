"use client";

import { BookOpen, Check } from "lucide-react";
import { useState } from "react";
import { Source, type Quote } from "@/components/home/demos/Source";

const CHECKS: { ask: string; found: Quote; gap: string; fix: string }[] = [
  { ask: "Personal phones at work", found: { file: "Handbook", page: 14, before: "5.3", quote: "Employees may use personal phones for work messages." }, gap: "It doesn’t say who pays for the phone, or what happens to work messages when someone leaves.", fix: "The Company will review a fair monthly amount for required work use of a personal phone. [VERIFY]" },
  { ask: "Working from home", found: { file: "Handbook", page: 9, before: "3.1", quote: "Office hours are 9 to 5, Monday to Friday, at the main office." }, gap: "Remote work isn’t mentioned, so this section may conflict with what people already do.", fix: "With a manager’s written approval, employees may work from another location on agreed days." },
];

/** Put a handbook to the test: the policy that applies, what it leaves out, and wording to add. */
export function HandbookDemo() {
  const [at, setAt] = useState(0);
  const [used, setUsed] = useState([false, false]);
  const c = CHECKS[at];
  return (
    <div className="w-win g-demo" role="group" aria-label="Example check of a made-up employee handbook">
      <div className="a-bar"><BookOpen size={16} aria-hidden /><b>Employee handbook</b><span>Policy check</span></div>
      <div className="i-tabs">{CHECKS.map((x, i) => <button key={x.ask} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{x.ask}</button>)}</div>
      <div className="g-three" key={at} aria-live="polite">
        <div><h4>What it says</h4><Source {...c.found} /></div>
        <div><h4>What it leaves out</h4><p>{c.gap}</p></div>
        <div data-used={used[at] || undefined}>
          <h4>Wording to add</h4>
          <p className="g-fix">{c.fix}</p>
          <div className="x-do"><button type="button" className="x-ok g-use" aria-pressed={used[at]} onClick={() => setUsed(used.map((u, i) => (i === at ? !u : u)))}>{used[at] ? <><Check size={16} aria-hidden /> Added to draft</> : "Use this wording"}</button></div>
        </div>
      </div>
    </div>
  );
}
