"use client";

import { Pause, Play } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { TRIAL_DAYS } from "@/lib/plans";
import { FEATURES } from "./cast";
import { DEMOS } from "./demos";
import { Person } from "./Person";
import { useSeen } from "./useSeen";

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * The top of the homepage: the offer, a panel of the product at work, and four people who are its tabs. The chosen one's bench comes to life, ends the headline and opens a panel.
 * The strip of tape under them is the clock. When it has been pulled all the way out, the next person starts.
 */
export function Stage({ signup }: { signup: string }) {
  const [on, setOn] = useState(0);
  const [playing, setPlaying] = useState(true);
  const top = useRef<HTMLElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const seen = useSeen(top, 0.2);

  const pick = (i: number) => {
    setOn(i);
    setPlaying(false);
  };
  const onKey = (e: KeyboardEvent) => {
    const last = FEATURES.length - 1;
    const next = e.key === "Home" ? 0 : e.key === "End" ? last : e.key in STEP ? (on + STEP[e.key] + FEATURES.length) % FEATURES.length : null;
    if (next === null) return;
    e.preventDefault();
    pick(next);
    tabs.current[next]?.focus();
  };

  return (
    <section className="h-top" ref={top} data-playing={(playing && seen) || undefined}>
      <div className="h-pitch">
        <h1>
          <span className="sr-only">Hand Whitlock the file. Get back the {FEATURES[0].phrase}.</span>
          <span aria-hidden="true">
            Hand Whitlock the file. <br />
            Get back the{" "}
            <span className="h-phrases">
              {FEATURES.map((c, i) => (
                <span key={c.id} className="h-phrase" data-on={i === on || undefined}>
                  {c.phrase}
                </span>
              ))}
            </span>
          </span>
        </h1>
        <p className="h-lede">
          Whitlock is an AI workspace for law firms. It reads your files and drafts the paperwork, and answers link to the page they came from, so you can check before you rely on them.
        </p>
        <div className="h-cta">
          <a href={signup} className="h-btn">Start free trial</a>
          <span>{TRIAL_DAYS} days free. No card needed.</span>
        </div>
      </div>

      <div className="h-cast" role="tablist" aria-label="What Whitlock does" onKeyDown={onKey}>
        {FEATURES.map((c, i) => (
          <button
            key={c.id}
            ref={(el) => { tabs.current[i] = el; }}
            type="button"
            role="tab"
            id={`tab-${c.id}`}
            aria-controls={`panel-${c.id}`}
            aria-selected={i === on}
            tabIndex={i === on ? 0 : -1}
            className="h-tab"
            style={{ "--i": i } as React.CSSProperties}
            onClick={() => pick(i)}
          >
            <Person who={c} on={i === on} />
            <span className="h-who"><b>{c.name}</b> <span>{c.job}</span></span>
            <span className="h-tape">{i === on && <i key={on} onAnimationEnd={() => setOn((on + 1) % FEATURES.length)} />}</span>
          </button>
        ))}
      </div>
      <button type="button" className="h-pause" onClick={() => setPlaying(!playing)}>
        {playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
        {playing ? "Pause" : "Play"}
      </button>

      <div className="h-panels">
        {FEATURES.map((c, i) => {
          const { label, view: View } = DEMOS[c.id];
          return (
            <div key={c.id} role="tabpanel" id={`panel-${c.id}`} aria-labelledby={`tab-${c.id}`} className="h-panel" data-on={i === on || undefined} inert={i !== on}>
              <div className="h-demo" role="img" aria-label={`Example with made-up files. ${label}`}>
                <View />
              </div>
              <div className="h-words">
                <h2>{c.title}</h2>
                <p>{c.text}</p>
                {c.care && <p className="h-care">{c.care}</p>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="h-note">The files and names in these examples are made up.</p>
    </section>
  );
}
