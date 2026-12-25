"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Line, Outcome } from "@/lib/hairline/line";
import "./process.css";

const SVG_NS = "http://www.w3.org/2000/svg";

/** A job in three steps, drawn as a line the documents move along. The steps under it keep time with the drawing. */
export function Process({ steps, outcome }: { steps: { title: string; text: string }[]; outcome: Outcome }) {
  const stage = useRef<HTMLDivElement>(null);
  const line = useRef<Line | null>(null);
  const tracks = useRef<(HTMLElement | null)[]>([]);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let gone = false;
    let stop = () => {};
    void import("@/lib/hairline/line").then((m) => {
      if (gone) return;
      const svg = document.createElementNS(SVG_NS, "svg");
      el.appendChild(svg);
      line.current = m.line(el, svg, {
        outcome,
        onStep: (step, done) => {
          setAt(step);
          tracks.current.forEach((t, i) => { if (t) t.style.transform = `scaleX(${i < step ? 1 : i === step ? done.toFixed(3) : 0})`; });
        },
      });
      stop = () => { line.current?.destroy(); line.current = null; svg.remove(); };
    });
    return () => { gone = true; stop(); };
  }, [outcome]);

  const toggle = () => { line.current?.play(!playing); setPlaying(!playing); };
  return (
    <div className="p-process">
      <div className="hairline p-line" ref={stage} aria-hidden="true" data-outcome={outcome} />
      <button type="button" className="p-hold" onClick={toggle} aria-label={playing ? "Pause the animation" : "Play the animation"}>
        {playing ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
      </button>
      <ol>
        {steps.map((s, i) => (
          <li key={s.title} data-state={i < at ? "done" : i === at ? "now" : "next"}>
            <i aria-hidden="true">{i + 1}</i>
            <u aria-hidden="true"><b ref={(el) => { tracks.current[i] = el; }} /></u>
            <h3><button type="button" onClick={() => line.current?.go(i)}>{s.title}</button></h3>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
