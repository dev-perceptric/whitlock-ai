"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { FigureName } from "@/lib/hairline/figures";

const SVG_NS = "http://www.w3.org/2000/svg";
const VIEW_BOX = "0 0 400 320";

/** What a screen shows before it has anything in it: a line drawing of what goes there, and how to start. */
export function EmptyState({ figure, title, children }: { figure: FigureName; title?: string; children?: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);

  // The drawings load on their own, so a screen that already has content never pays for them.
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

  return (
    <div className="empty">
      <div className="hairline" ref={stage} aria-hidden="true" data-figure={figure} />
      {title && <div className="em-title">{title}</div>}
      {children}
    </div>
  );
}
