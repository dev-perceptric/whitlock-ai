"use client";

import { Check, FileText, Loader, Play, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useSteps } from "./useSteps";

/** A made-up file, the steps that run on it, and what comes back. Each row is a finding and where it's from. */
export type Job = { file: string; steps: string[]; result: { name: string; rows: [text: string, at: string][] }[] };

const DEPOSITION: Job = {
  file: "Deposition of T. Marsh",
  steps: ["Summarize by topic", "List admissions and follow-ups"],
  result: [
    { name: "Admissions", rows: [["“I was on a call when the light changed.”", "42:7"], ["“Maybe 40. It could have been a bit more.”", "38:14"]] },
    { name: "Follow-ups", rows: [["Ask for his phone records from that hour", "42:7"], ["Ask why he called the office before 911", "51:7"]] },
  ],
};

/** A workflow running from start to finish. Without a `job` it's a deposition summary. */
export function WorkflowDemo({ job = DEPOSITION }: { job?: Job }) {
  const { file, steps, result } = job;
  const { box, step, going, done, restart } = useSteps(steps.length * 2, false);
  const [tab, setTab] = useState(0);
  const run = () => {
    setTab(0);
    restart();
  };
  return (
    <div className="w-win f-demo" ref={box} role="group" aria-label="Example workflow run on a made-up file">
      <div className="a-bar"><FileText size={16} aria-hidden /><b>{file}</b><button type="button" className="f-run" disabled={going && !done} onClick={run}>{going || done ? <RotateCcw size={15} aria-hidden /> : <Play size={15} aria-hidden />} {done ? "Run again" : going ? "Running..." : "Run"}</button></div>
      <ol>
        {steps.map((s, i) => {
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
          {result.map((r, i) => <button key={r.name} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>{r.name}</button>)}
        </div>
        <ul key={tab}>
          {result[tab].rows.map(([text, at]) => <li key={text}>{text} <span>{at.replace(/(§|p\.) /, "$1\u00a0")}</span></li>)}
        </ul>
      </div>
    </div>
  );
}
