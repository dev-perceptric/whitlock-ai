"use client";

import { useState } from "react";

type Choice = "applied" | "skipped";

const ISSUES = [
  { title: "Only one side covers losses", find: "Recipient shall indemnify Discloser", put: "Each party shall indemnify the other" },
  { title: "Secrecy never ends", find: "forever", put: "for three years" },
  { title: "No exception for court orders", find: "to anyone", put: "to anyone, unless the law requires it" },
];

/** The Word add-in. Applying a fix puts it in the document as a tracked change. */
export function WordDemo() {
  const [done, setDone] = useState<(Choice | undefined)[]>([]);
  const [look, setLook] = useState(0);
  const left = ISSUES.filter((_, i) => !done[i]).length;
  const set = (i: number, c?: Choice) => {
    setDone(ISSUES.map((_, k) => (k === i ? c : done[k])));
    setLook(i);
  };
  const spot = (i: number) =>
    done[i] === "applied" ? (
      <><del>{ISSUES[i].find}</del> <ins>{ISSUES[i].put}</ins></>
    ) : (
      <span className="d-spot" data-look={i === look || undefined} data-off={done[i] === "skipped" || undefined}>{ISSUES[i].find}</span>
    );
  return (
    <div className="w-win d-word" role="group" aria-label="Example contract in Word with Whitlock’s suggestions">
      <div className="d-desk">
        <div className="d-paper">
          <h4>Non-Disclosure Agreement</h4>
          <p>3. Duty. Recipient shall not disclose Confidential Information {spot(2)}.</p>
          <p>4. Term. Recipient shall keep it secret {spot(1)}.</p>
          <p>5. Losses. {spot(0)} against any loss from a breach.</p>
        </div>
      </div>
      <div className="d-pane">
        <div className="a-bar"><b>Whitlock</b><span>{left ? `${left} to review` : "All done"}</span></div>
        {ISSUES.map((x, i) => (
          <div key={x.title} className="d-issue">
            <b>{x.title}</b>
            {done[i] ? (
              <p className="d-did">{done[i] === "applied" ? "Applied." : "Skipped."} <button type="button" onClick={() => set(i)}>Undo</button></p>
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
