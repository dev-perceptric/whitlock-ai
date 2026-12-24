"use client";

import { useRef, useState } from "react";

type Choice = "applied" | "skipped";

const ISSUES = [
  { title: "Confidentiality never ends", level: "high", from: "Playbook", why: "Your playbook asks for a fixed end date, usually three years.", find: "forever", put: "for three years after this Agreement ends" },
  { title: "Only one side covers losses", level: "high", from: "Risk", why: "Your client carries all of the risk. A mutual clause is a common ask.", find: "Recipient shall indemnify Discloser", put: "Each party shall indemnify the other" },
  { title: "No carve-out for legal requests", level: "medium", from: "Playbook", why: "Your client may have to share information if a court orders it.", find: "to any person for any reason", put: "to any person, except where the law requires it" },
  { title: "Wrong party name", level: "low", from: "Proofread", why: "The first page says “Northwind Analytics, Inc.”", find: "Northwind Analytic", put: "Northwind Analytics" },
];

/** The Word add-in. Applying a fix puts it in the document as a tracked change. */
export function WordDemo() {
  const [done, setDone] = useState<(Choice | undefined)[]>([]);
  const [look, setLook] = useState(0);
  const paper = useRef<HTMLDivElement>(null);
  const left = ISSUES.filter((_, i) => !done[i]).length;
  const set = (i: number, c?: Choice) => {
    setDone(ISSUES.map((_, k) => (k === i ? c : done[k])));
    setLook(i);
  };
  const show = (i: number) => {
    setLook(i);
    const el = paper.current?.querySelector<HTMLElement>(`[data-issue="${i}"]`);
    if (el && paper.current) paper.current.scrollTo({ top: el.offsetTop - paper.current.clientHeight / 2, behavior: "smooth" });
  };
  const spot = (i: number) => (
    <span data-issue={i} data-look={i === look || undefined}>
      {done[i] === "applied" ? <><del>{ISSUES[i].find}</del> <ins>{ISSUES[i].put}</ins></> : <span className="d-spot" data-off={done[i] === "skipped" || undefined}>{ISSUES[i].find}</span>}
    </span>
  );
  return (
    <div className="w-win d-word" role="group" aria-label="Example contract in Word with Whitlock’s suggestions">
      <div className="d-ribbon" aria-hidden="true"><b>Northwind NDA.docx</b><span>Home</span><span>Insert</span><span>Review</span><span data-on>Whitlock</span></div>
      <div className="d-desk" ref={paper} tabIndex={0} aria-label="The contract">
        <div className="d-paper">
          <h4>Non-Disclosure Agreement</h4>
          <p>This Agreement is between Northwind Analytics, Inc. (“Discloser”) and Quarry Lane Partners LLC (“Recipient”).</p>
          <p><b>1. Purpose.</b> {spot(3)} will share information with Recipient so the parties can discuss a possible services contract.</p>
          <p><b>2. Confidential Information.</b> This means any business, financial or technical information that Discloser shares and marks as confidential.</p>
          <p><b>3. Duty.</b> Recipient shall not disclose Confidential Information {spot(2)}.</p>
          <p><b>4. Term.</b> Recipient shall keep the Confidential Information secret {spot(0)}.</p>
          <p><b>5. Indemnity.</b> {spot(1)} against any loss caused by a breach of this Agreement.</p>
          <p><b>6. Governing law.</b> The laws of the State of New York govern this Agreement.</p>
        </div>
      </div>
      <div className="d-pane">
        <div className="a-bar"><b>Review</b><span>{ISSUES.length} issues · Playbook: NDA</span></div>
        <div className="d-list">
          {ISSUES.map((x, i) => (
            <div key={x.title} className="d-issue">
              <div><i data-level={x.level}>{x.level}</i><small>{x.from}</small></div>
              <b>{x.title}</b>
              <p>{x.why}</p>
              {done[i] ? (
                <p className="d-did">{done[i] === "applied" ? "Applied as a tracked change." : "Skipped."} <button type="button" onClick={() => set(i)}>Undo</button></p>
              ) : (
                <div className="d-do">
                  <button type="button" className="d-yes" onClick={() => { set(i, "applied"); show(i); }}>Apply</button>
                  <button type="button" onClick={() => set(i, "skipped")}>Skip</button>
                  <button type="button" className="d-find" onClick={() => show(i)}>Show in document</button>
                </div>
              )}
            </div>
          ))}
        </div>
        <button type="button" className="d-all" disabled={!left} onClick={() => setDone(ISSUES.map((_, i) => done[i] ?? "applied"))}>
          {left ? `Apply ${left === ISSUES.length ? "all " : "the last "}${left} as tracked changes` : "All done. Review the changes in Word"}
        </button>
      </div>
    </div>
  );
}
