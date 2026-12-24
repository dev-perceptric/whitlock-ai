"use client";

import { Check, FileText } from "lucide-react";
import { useState } from "react";
import { Source, type Quote } from "@/components/home/demos/Source";

const SECTIONS = ["Liability", "Treatment", "Medical specials", "Pain and suffering", "Demand"];
const TREATMENT = 1;
const SOURCES: Quote[] = [
  { file: "ER records", page: 2, before: "Arrived by ambulance.", quote: "Reports low back pain, 7 out of 10, since the collision." },
  { file: "MRI report", page: 1, quote: "Disc herniation at L4-L5.", after: "No fracture." },
];

/** One section of a demand letter: open its sources, fill the blank Whitlock left, then approve it. */
export function DemandDemo() {
  const [at, setAt] = useState(0);
  const [filled, setFilled] = useState(false);
  const [approved, setApproved] = useState(false);
  const cite = (i: number) => <button type="button" className="i-cite" aria-pressed={i === at} aria-label={`Source ${i + 1}`} onClick={() => setAt(i)}>{i + 1}</button>;
  return (
    <div className="w-win z-demo" role="group" aria-label="Example demand letter for a made-up client">
      <div className="a-bar"><FileText size={16} aria-hidden /><b>Demand letter: Reyes</b><span>{approved ? "1 of 5 approved" : "Draft"}</span></div>
      <div className="z-split">
        <ol>
          {SECTIONS.map((s, i) => <li key={s} data-now={i === TREATMENT || undefined}>{i === TREATMENT && approved ? <Check size={16} aria-label="Approved" /> : <i>{i + 1}</i>} {s}</li>)}
        </ol>
        <div className="z-letter">
          <p>
            Ms. Reyes went to the emergency room with back pain she rated 7 out of 10 {cite(0)}. An MRI showed a disc herniation {cite(1)}. She missed{" "}
            {filled ? <ins>three weeks of work</ins> : <mark>[CONFIRM: time off work]</mark>}.
          </p>
          <div className="x-do">
            <button type="button" className="z-fill" aria-pressed={filled} onClick={() => { setFilled(!filled); setApproved(false); }}>{filled ? "Undo" : "Fill in the blank"}</button>
            <button type="button" className="x-ok" aria-pressed={approved} disabled={!filled || approved} onClick={() => setApproved(true)}>{approved ? "Section approved" : "Approve section"}</button>
          </div>
        </div>
        <div className="i-source" aria-live="polite"><Source {...SOURCES[at]} /></div>
      </div>
    </div>
  );
}
