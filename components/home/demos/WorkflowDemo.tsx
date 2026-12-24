"use client";

import { Check, FileText, Loader, RotateCcw } from "lucide-react";
import { useSteps } from "./useSteps";

const STEPS = [
  { name: "Summary by topic", out: "Speed, phone use, road conditions, the call to the office" },
  { name: "Admissions and follow-ups", out: "Admits he was on the phone, 42:7" },
];

/** A deposition summary running from start to finish. */
export function WorkflowDemo() {
  const { box, step, done, restart } = useSteps(STEPS.length + 1);
  return (
    <div className="w-win f-demo" ref={box} role="group" aria-label="Example workflow run on a made-up deposition">
      <div className="a-bar"><b>Deposition summary</b><span>{done ? "Done" : "Running"}</span></div>
      <p className="f-file"><FileText size={15} aria-hidden /> Deposition of T. Marsh.pdf <span>212 pages</span></p>
      <ol>
        {STEPS.map((s, i) => (
          <li key={s.name} data-state={step > i + 1 || done ? "done" : step > i ? "now" : "next"}>
            <i>{step > i + 1 || done ? <Check size={14} aria-hidden /> : step > i ? <Loader size={14} aria-hidden /> : i + 1}</i>
            <span><b>{s.name}</b><small>{s.out}</small></span>
          </li>
        ))}
      </ol>
      <div className="f-out" data-on={done || undefined}>
        <b>Key admission</b>
        <p>“I was on a call when the light changed.” <span>page 42, line 7</span></p>
        <button type="button" onClick={restart} tabIndex={done ? 0 : -1}><RotateCcw size={14} aria-hidden /> Run it again</button>
      </div>
    </div>
  );
}
