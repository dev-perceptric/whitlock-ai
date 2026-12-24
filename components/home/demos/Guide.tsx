"use client";

import { MousePointer2, Pause, Play } from "lucide-react";
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/** One step of a demo: what's happening, and the button to press. `after` waits for something to show up first. */
export type Move = { say: string; click: string; after?: string; hold?: number };

const TRAVEL_MS = 700;
const PRESS_MS = 180;
const HOLD_MS = 2100;
const REST_MS = 2600;
const POLL_MS = 80;
const GIVE_UP_MS = 9000;

const stillness = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Bring a button into view inside its own scrolling list. The page itself never moves. */
function reveal(el: HTMLElement, stage: HTMLElement): boolean {
  for (let p = el.parentElement; p && p !== stage; p = p.parentElement) {
    if (p.scrollHeight <= p.clientHeight + 4 || !/auto|scroll/.test(getComputedStyle(p).overflowY)) continue;
    const a = el.getBoundingClientRect();
    const b = p.getBoundingClientRect();
    if (a.top >= b.top && a.bottom <= b.bottom) return false;
    p.scrollTo({ top: p.scrollTop + a.top - b.top - (b.height - a.height) / 2, behavior: "smooth" });
    return true;
  }
  return false;
}

/**
 * Plays a demo by itself: a pointer moves to each button and presses it, and the steps above say what's going on.
 * It plays only near the middle of the screen, and stops as soon as someone uses the demo themselves.
 */
export function Guide({ moves, children }: { moves: Move[]; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const pointer = useRef<HTMLSpanElement>(null);
  const next = useRef(0);
  const skipTo = useRef(0);
  const touched = useRef(false);
  const [near, setNear] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [run, setRun] = useState(0);
  const [at, setAt] = useState(0);

  useEffect(() => {
    if (stillness()) setPlaying(false);
    if (!box.current) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "-42% 0px -42% 0px" });
    io.observe(box.current);
    return () => io.disconnect();
  }, []);

  const startAt = useCallback((i: number) => {
    next.current = 0;
    skipTo.current = i;
    touched.current = false;
    setAt(i);
    setRun((r) => r + 1);
    setPlaying(true);
  }, []);

  useEffect(() => {
    const el = stage.current;
    if (!playing || !near || !el) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const wait = (ms: number) => new Promise<void>((done) => { timer = setTimeout(done, ms); });
    const find = async (selector: string) => {
      for (let t = 0; live && t < GIVE_UP_MS; t += POLL_MS) {
        const hit = el.querySelector<HTMLElement>(selector);
        if (hit && !hit.closest("[inert]") && !hit.matches(":disabled")) return hit;
        await wait(POLL_MS);
      }
      return null;
    };
    const play = async () => {
      await wait(next.current ? 300 : 900);
      while (live && next.current < moves.length) {
        const i = next.current;
        const fast = i < skipTo.current;
        const move = moves[i];
        if (move.after && !(await find(move.after))) break;
        const target = await find(move.click);
        if (!live || !target) break;
        if (!fast) {
          setAt(i);
          if (reveal(target, el)) await wait(450);
          if (!live) return;
          const a = target.getBoundingClientRect();
          const b = el.getBoundingClientRect();
          const x = a.left - b.left + Math.min(a.width * 0.6, 150);
          if (pointer.current) {
            pointer.current.style.transform = `translate(${x}px, ${a.top - b.top + a.height * 0.55}px)`;
            pointer.current.dataset.on = "";
          }
          await wait(TRAVEL_MS);
          if (!live) return;
          pointer.current?.setAttribute("data-press", "");
          await wait(PRESS_MS);
          pointer.current?.removeAttribute("data-press");
          if (!live) return;
        }
        next.current = i + 1;
        target.click();
        await wait(fast ? POLL_MS : (move.hold ?? HOLD_MS));
        // Keep the tallest height seen, so the page below doesn't jump on the next round.
        el.style.minHeight = `${Math.max(el.offsetHeight, parseFloat(el.style.minHeight) || 0)}px`;
      }
      if (!live) return;
      await wait(REST_MS);
      if (live) startAt(0);
    };
    void play();
    const hide = pointer.current;
    return () => {
      live = false;
      clearTimeout(timer);
      hide?.removeAttribute("data-on");
      hide?.removeAttribute("data-press");
    };
  }, [playing, near, run, moves, startAt]);

  useEffect(() => {
    const clear = () => { if (stage.current) stage.current.style.minHeight = ""; };
    window.addEventListener("resize", clear);
    return () => window.removeEventListener("resize", clear);
  }, []);

  /** A real press or key means someone wants to try it. The pointer's own presses never come through here. */
  const takeOver = () => {
    if (!playing) return;
    touched.current = true;
    setPlaying(false);
  };
  const toggle = () => {
    if (playing) setPlaying(false);
    else if (touched.current || stillness()) startAt(0);
    else setPlaying(true);
  };

  return (
    <div className="g-box" ref={box}>
      <div className="g-bar">
        <ol>
          {moves.map((m, i) => (
            <li key={m.say} data-state={i < at ? "done" : i === at ? "now" : "next"}>
              <button type="button" aria-current={i === at ? "step" : undefined} onClick={() => startAt(i)}>{m.say}</button>
            </li>
          ))}
        </ol>
        <button type="button" className="g-play" onClick={toggle}>
          {playing ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />} {playing ? "Pause" : "Play"}
        </button>
      </div>
      <div className="g-stage" ref={stage} aria-busy={playing} onPointerDownCapture={takeOver} onKeyDownCapture={(e) => { if (e.key !== "Tab") takeOver(); }}>
        <Fragment key={run}>{children}</Fragment>
        <span className="g-point" ref={pointer} aria-hidden="true"><MousePointer2 size={26} /></span>
      </div>
    </div>
  );
}
