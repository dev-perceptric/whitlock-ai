"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useSeen } from "./useSeen";

const FACTS = [
  { kind: "Visit", text: "Harbor Emergency Department, March 2, 2026" },
  { kind: "Injury", text: "Low back pain, 7 out of 10, from the day of the crash" },
  { kind: "Diagnosis", text: "Lumbar strain, which is a pulled muscle in the lower back" },
  { kind: "Missing", text: "Physical therapy. She was referred, and there are no records yet" },
  { kind: "Bill", text: "$4,180.00 for this visit" },
];
const NEXT_MS = 2600;

/** A made-up record on the left, the facts read from it on the right, and a length of tape from one to the other. */
export function OnePage() {
  const [on, setOn] = useState(0);
  const [held, setHeld] = useState(false);
  const [tape, setTape] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box, 0.4);

  useEffect(() => {
    if (!seen || held || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setOn((on + 1) % FACTS.length), NEXT_MS);
    return () => clearTimeout(t);
  }, [seen, held, on]);

  const measure = useCallback(() => {
    const el = box.current, from = el?.querySelector(`[data-mark="${on}"]`), to = el?.querySelector(`[data-fact="${on}"]`);
    if (!el || !from || !to) return;
    const o = el.getBoundingClientRect(), a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    // Side by side, the tape runs across. On a phone they are stacked, and the highlight says enough.
    if (b.left < a.right) return setTape("");
    const x0 = a.right - o.left, y0 = a.top + a.height / 2 - o.top, x1 = b.left - o.left, y1 = b.top + b.height / 2 - o.top, bend = (x1 - x0) * 0.5;
    setTape(`M${x0} ${y0}C${x0 + bend} ${y0} ${x1 - bend} ${y1} ${x1} ${y1}`);
  }, [on]);
  useEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [measure]);

  const m = (i: number, text: ReactNode) => (
    <mark data-mark={i} data-on={i === on || undefined}>{text}</mark>
  );
  const choose = (i: number) => {
    setOn(i);
    setHeld(true);
  };

  return (
    <div className="h-one" ref={box}>
      <div className="h-record">
        <header><b>Harbor Emergency Department</b><span>Page 2 of 9</span></header>
        <p>Patient: M. Reyes<br />{m(0, "Date of visit: 03/02/2026")}</p>
        <p>Restrained driver, rear-ended at a red light by a delivery truck this morning. {m(1, "Reports low back pain, 7/10")}, since the collision. No loss of consciousness.</p>
        <p>X-ray, lower spine: no fracture seen.</p>
        <p>Assessment: {m(2, "lumbar strain")}.</p>
        <p>Plan: rest, ibuprofen as needed. {m(3, "Refer to physical therapy")}, to start within a week.</p>
        <p className="h-charge">{m(4, "Charges this visit: $4,180.00")}</p>
      </div>
      <ul className="h-facts">
        {FACTS.map((f, i) => (
          <li key={f.kind}>
            <button type="button" data-fact={i} aria-pressed={i === on} onClick={() => choose(i)} onPointerEnter={(e) => e.pointerType === "mouse" && choose(i)}>
              <b>{f.kind}</b>
              <span>{f.text}</span>
            </button>
          </li>
        ))}
      </ul>
      <svg className="h-pull" aria-hidden="true"><path key={tape} d={tape} pathLength={1} /></svg>
    </div>
  );
}
