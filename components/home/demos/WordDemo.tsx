"use client";

import { useState } from "react";

type Choice = "applied" | "skipped";

const ISSUES = [
  { title: "Confidentiality never ends", level: "high", why: "Your playbook asks for a fixed end date.", from: "forever", to: "for three years after this Agreement ends" },
  { title: "One-sided indemnity", level: "medium", why: "Only your client has to cover losses.", from: "Recipient shall indemnify Discloser", to: "Each party shall indemnify the other" },
];

/** The Word add-in. Applying a fix puts it in the document as a tracked change. */
export function WordDemo() {
  const [done, setDone] = useState<(Choice | undefined)[]>([]);
  const set = (i: number, c?: Choice) => setDone(ISSUES.map((_, k) => (k === i ? c : done[k])));
  const change = (i: number) => (done[i] === "applied" ? <><del>{ISSUES[i].from}</del> <ins>{ISSUES[i].to}</ins></> : <span className="d-spot" data-off={done[i] === "skipped" || undefined}>{ISSUES[i].from}</span>);
  return (
    <div className="d-word" role="group" aria-label="Example contract in Word with Whitlock’s suggestions">
      <div className="d-paper">
        <span>Northwind NDA.docx</span>
        <p><b>6. Term.</b> Recipient shall keep the Confidential Information secret {change(0)}.</p>
        <p><b>7. Indemnity.</b> {change(1)} against any loss caused by a breach of this Agreement.</p>
      </div>
      <div className="w-win d-pane">
        <div className="a-bar"><b>Whitlock</b><span>2 issues</span></div>
        {ISSUES.map((x, i) => (
          <div key={x.title} className="d-issue">
            <div><i data-level={x.level}>{x.level}</i><b>{x.title}</b></div>
            <p>{x.why}</p>
            {done[i] ? (
              <p className="d-did">{done[i] === "applied" ? "Applied as a tracked change." : "Skipped."} <button type="button" onClick={() => set(i)}>Undo</button></p>
            ) : (
              <div className="d-do">
                <button type="button" className="d-yes" onClick={() => set(i, "applied")}>Apply</button>
                <button type="button" onClick={() => set(i, "skipped")}>Skip</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
