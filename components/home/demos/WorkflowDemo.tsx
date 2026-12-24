"use client";

import { Check, FileText, Loader, Play, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useSteps } from "./useSteps";

const STEPS = [
  { name: "Summary by topic", out: "Four topics, with page and line numbers" },
  { name: "Admissions and follow-ups", out: "Two admissions, one answer that changed, three follow-ups" },
];

const RESULT = [
  {
    name: "Topics",
    rows: [
      ["Phone use", "Took a hands-free call from dispatch while driving", "41:3 to 43:18"],
      ["Speed", "Going “about 40” in a 35 zone", "38:12"],
      ["Road", "Dry, clear, light traffic", "36:20"],
      ["After the crash", "Called the office before he called 911", "51:7"],
    ],
  },
  {
    name: "Admissions",
    rows: [
      ["On a call", "“I was on a call when the light changed.”", "42:7"],
      ["Over the limit", "“Maybe 40. It could have been a bit more.”", "38:14"],
      ["Answer changed", "First said he braked early, then said he “didn’t have time to brake”", "44:2, 47:19"],
    ],
  },
  {
    name: "Follow-ups",
    rows: [
      ["Request", "Phone records for the hour before the crash", "42:7"],
      ["Request", "The dispatch log and the company’s phone policy", "43:1"],
      ["Ask", "Why he called the office first", "51:7"],
    ],
  },
];

/** A deposition summary running from start to finish, and what comes back. */
export function WorkflowDemo() {
  const { box, step, going, done, restart } = useSteps(STEPS.length * 2, false);
  const [tab, setTab] = useState(0);
  const again = () => {
    setTab(0);
    restart();
  };
  return (
    <div className="w-win f-demo" ref={box} role="group" aria-label="Example workflow run on a made-up deposition">
      <div className="a-bar"><b>Deposition summary</b><span>{done ? "Done" : going ? "Running..." : "2 steps"}</span><button type="button" className="f-run" disabled={going && !done} onClick={again}>{going || done ? <RotateCcw size={14} aria-hidden /> : <Play size={14} aria-hidden />} {going || done ? "Run again" : "Run"}</button></div>
      <p className="f-file"><FileText size={15} aria-hidden /> Deposition of T. Marsh.pdf <span>212 pages</span></p>
      <ol>
        {STEPS.map((s, i) => {
          const state = step >= (i + 1) * 2 || done ? "done" : going && step >= i * 2 ? "now" : "next";
          return (
            <li key={s.name} data-state={state}>
              <i>{state === "done" ? <Check size={14} aria-hidden /> : state === "now" ? <Loader size={14} aria-hidden /> : i + 1}</i>
              <span><b>{s.name}</b><small>{s.out}</small></span>
            </li>
          );
        })}
      </ol>
      <div className="f-out" data-on={done || undefined} inert={!done}>
        <div className="f-tabs">
          {RESULT.map((r, i) => <button key={r.name} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>{r.name}</button>)}
        </div>
        <dl key={tab}>
          {RESULT[tab].rows.map(([what, text, at]) => (
            <div key={text}><dt>{what}</dt><dd>{text}</dd><dd>{at}</dd></div>
          ))}
        </dl>
      </div>
    </div>
  );
}
