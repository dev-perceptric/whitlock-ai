"use client";

import { ArrowUp, Check, Plus, Workflow } from "lucide-react";
import { useCallback, useState } from "react";
import { Typed } from "@/components/home/demos/Typed";

const JOB = "Read a lease, list who pays for repairs, then write the client a short note.";
const STEPS = [
  { name: "Find the repair clauses", text: "Quote each clause about repairs, with its section." },
  { name: "List who pays", text: "Make a table of each repair and who covers it." },
  { name: "Write the note", text: "Explain the table to the client in plain English." },
];
const EXTRA = { name: "Flag anything unusual", text: "Point out a repair duty that’s out of the ordinary for this kind of lease." };

/** Describe a job in a sentence, look over the steps, add one of your own, then save it. */
export function BuildDemo() {
  const [stage, setStage] = useState<"start" | "typing" | "steps" | "saved">("start");
  const [extra, setExtra] = useState(false);
  const typed = useCallback(() => setStage("steps"), []);
  const steps = extra ? [...STEPS.slice(0, 2), EXTRA, STEPS[2]] : STEPS;
  const ready = stage === "steps" || stage === "saved";
  return (
    <div className="w-win b-demo" role="group" aria-label="Example of building a workflow from a description">
      <div className="a-bar"><Workflow size={16} aria-hidden /><b>New workflow</b><span>{stage === "saved" ? "Saved for the firm" : "Not saved yet"}</span></div>
      <div className="b-ask">
        <p data-empty={stage === "start" || undefined}>{stage === "start" ? "Describe the job..." : stage === "typing" ? <Typed text={JOB} onDone={typed} /> : JOB}</p>
        <button type="button" className="b-go" aria-label="Set up the steps" disabled={stage !== "start"} onClick={() => setStage("typing")}><ArrowUp size={18} aria-hidden /></button>
      </div>
      <ol className="b-steps" data-on={ready || undefined} inert={!ready}>
        {steps.map((s, i) => <li key={s.name} data-new={s === EXTRA || undefined}><i>{i + 1}</i><span><b>{s.name}</b>{s.text}</span></li>)}
      </ol>
      <div className="b-foot x-do" inert={!ready} data-on={ready || undefined}>
        <button type="button" className="b-add" disabled={extra || stage === "saved"} onClick={() => setExtra(true)}><Plus size={16} aria-hidden /> Add a step</button>
        <button type="button" className="x-ok b-save" aria-pressed={stage === "saved"} disabled={stage === "saved"} onClick={() => setStage("saved")}>{stage === "saved" ? <><Check size={16} aria-hidden /> Saved</> : "Save workflow"}</button>
      </div>
    </div>
  );
}
