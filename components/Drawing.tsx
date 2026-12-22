"use client";

import { useEffect, useRef } from "react";
import type { FigureName } from "@/lib/hairline/figures";

const SVG_NS = "http://www.w3.org/2000/svg";
const VIEW_BOX = "0 0 400 320";

/** One of Whitlock's line drawings. It plays on its own and answers the pointer; the text beside it says what it means. */
export function Drawing({ figure }: { figure: FigureName }) {
  const stage = useRef<HTMLDivElement>(null);

  // The drawings load on their own, so a screen without one never pays for them.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let stop = () => {};
    let gone = false;
    void Promise.all([import("@/lib/hairline/figures"), import("@/lib/hairline/stage")]).then(([{ FIGURES }, { tour }]) => {
      if (gone) return;
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("viewBox", VIEW_BOX);
      el.appendChild(svg);
      const drawing = FIGURES[figure](el, svg);
      const lap = tour(el, drawing.tour);
      stop = () => {
        lap.stop();
        drawing.destroy();
        svg.remove();
      };
    });
    return () => {
      gone = true;
      stop();
    };
  }, [figure]);

  return <div className="hairline" ref={stage} aria-hidden="true" data-figure={figure} />;
}
