"use client";

import { Check, FileText, Loader, Play, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useSteps } from "./useSteps";

const STEPS = ["Summarize by topic", "List admissions and follow-ups"];
const RESULT = [
  { name: "Admissions", rows: [["“I was on a call when the light changed.”", "42:7"], ["“Maybe 40. It could have been a bit more.”", "38:14"]] },
  { name: "Follow-ups", rows: [["Ask for his phone records from that hour", "42:7"], ["Ask why he called the office before 911", "51:7"]] },
];

/** A deposition summary running from start to finish, and what comes back. */
export function WorkflowDemo() {
  const { box, step, going, done, restart } = useSteps(STEPS.length * 2, false);
  const [tab, setTab] = useState(0);
  const run = () => {
    setTab(0);
    restart();
  };
  return (
    <div className="w-win f-demo" ref={box} role="group" aria-label="Example workflow run on a made-up deposition">
      <div className="a-bar"><FileText size={16} aria-hidden /><b>Deposition of T. Marsh</b><button type="button" className="f-run" disabled={going && !done} onClick={run}>{going || done ? <RotateCcw size={15} aria-hidden /> : <Play size={15} aria-hidden />} {done ? "Run again" : going ? "Running..." : "Run"}</button></div>
      <ol>
        {STEPS.map((s, i) => {
          const state = step >= (i + 1) * 2 || done ? "done" : going && step >= i * 2 ? "now" : "next";
          return (
            <li key={s} data-state={state}>
              <i>{state === "done" ? <Check size={16} aria-hidden /> : state === "now" ? <Loader size={16} aria-hidden /> : i + 1}</i>
              {s}
            </li>
          );
        })}
      </ol>
      <div className="f-out" data-on={done || undefined} inert={!done}>
        <div className="f-tabs">
          {RESULT.map((r, i) => <button key={r.name} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>{r.name}</button>)}
        </div>
        <ul key={tab}>
          {RESULT[tab].rows.map(([text, at]) => <li key={text}>{text} <span>{at}</span></li>)}
        </ul>
      </div>
    </div>
  );
}
