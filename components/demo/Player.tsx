"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import "./demo.css";

/** Where the pointer clicks to reach the next screen, in percent from the left and the top. */
export type Point = [number, number];
/** `src` has no ending: each screen has a wide picture and one from a phone. */
export type Frame = { src: string; alt: string; label: string; icon: ReactNode; at?: Point; tap?: Point };

/** How long a screen stays before the next one. The pointer in demo.css clicks just before. */
const STAY = 2800;
const START: Point = [62, 88];

const place = ({ at = START, tap = START }: Pick<Frame, "at" | "tap">) => ({ "--x": `${at[0]}%`, "--y": `${at[1]}%`, "--tx": `${tap[0]}%`, "--ty": `${tap[1]}%` }) as CSSProperties;

/** Screens of the app, one after another, with a pointer that shows where to click. It plays once, when someone can see it. */
export function Player({ frames }: { frames: Frame[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = frames.length - 1;

  useEffect(() => {
    const el = box.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      setPlaying(true);
      seen.disconnect();
    }, { threshold: 0.6 });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (on === last) return setPlaying(false);
    const next = setTimeout(() => setOn(on + 1), STAY);
    return () => clearTimeout(next);
  }, [playing, on, last]);

  const show = (n: number, play: boolean) => {
    setOn(n);
    setPlaying(play);
  };
  const { at, tap } = frames[on];

  return (
    <div className="ad">
      <div className="ad-screen" ref={box}>
        {frames.map((f, i) => (
          <picture key={f.src} data-on={i === on || undefined} aria-hidden={i !== on || undefined}>
            <source media="(max-width: 720px)" srcSet={`${f.src}-phone.webp`} />
            <img src={`${f.src}.webp`} alt={f.alt} width={1200} height={750} loading="lazy" decoding="async" />
          </picture>
        ))}
        {playing && (at || tap) && (
          <span className="ad-point" key={on} style={place(frames[on])} data-wide={at ? "" : undefined} data-phone={tap ? "" : undefined} aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M5 2.5 19.5 13l-6.6.9L9.4 20z" /></svg>
          </span>
        )}
      </div>
      <div className="ad-bar">
        <ol style={{ "--steps": frames.length } as CSSProperties}>
          {frames.map((f, i) => (
            <li key={f.label}><button type="button" aria-current={i === on ? "step" : undefined} onClick={() => show(i, false)}>{f.icon}<span>{f.label}</span></button></li>
          ))}
        </ol>
        <button type="button" className="ad-again" onClick={() => show(0, true)}><RotateCcw size={18} aria-hidden /><span className="f-hidden">Replay</span></button>
      </div>
    </div>
  );
}
