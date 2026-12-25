"use client";

import { useRef, useState } from "react";
import poster from "./features/poster.webp";

const VIDEO_ID = "demo-video";
/** Where each part of the video starts, in seconds. */
const STEPS = [
  { at: 0, name: "Add files" },
  { at: 4.6, name: "Ask" },
  { at: 10.6, name: "See the source" },
  { at: 19.8, name: "Compare" },
  { at: 27.4, name: "Check" },
  { at: 34.4, name: "Get reminders" },
];
/** Each part fades in, so a jump lands just after its start. */
const FADE = 0.4;

const play = (video: HTMLVideoElement) => {
  // The browser may refuse. The video's own play button still works.
  video.play().catch(() => undefined);
};

/** The button at the top of the page that takes you to the video and starts it. */
export function WatchButton() {
  const watch = () => {
    const video = document.getElementById(VIDEO_ID) as HTMLVideoElement | null;
    if (!video) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    video.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
    video.focus({ preventScroll: true });
    play(video);
  };
  return (
    <button type="button" className="h-btn plain f-watch" onClick={watch}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" /></svg>Watch the demo
    </button>
  );
}

/** The product video, with a button for each part. */
export function Film() {
  const video = useRef<HTMLVideoElement>(null);
  const [step, setStep] = useState(-1);
  const follow = () => {
    const now = video.current?.currentTime ?? 0;
    setStep(now > 0 ? STEPS.filter((s) => s.at <= now).length - 1 : -1);
  };
  const jump = (at: number) => {
    if (!video.current) return;
    video.current.currentTime = at + FADE;
    play(video.current);
  };
  return (
    <section className="f-film" aria-label="Product demo">
      <video
        id={VIDEO_ID}
        ref={video}
        controls
        playsInline
        preload="metadata"
        poster={poster.src}
        width={1600}
        height={1000}
        aria-label="A 43-second look at Whitlock, without sound. Captions name each step."
        onTimeUpdate={follow}
        onSeeked={follow}
      >
        <source src="/home/whitlock-demo.mp4" type="video/mp4" />
      </video>
      <ol>
        {STEPS.map((s, i) => (
          <li key={s.name}>
            <button type="button" onClick={() => jump(s.at)} aria-current={i === step ? "step" : undefined}><b>{i + 1}</b>{s.name}</button>
          </li>
        ))}
      </ol>
      <p>Screens from the Whitlock app, with made-up contracts. 43 seconds, no sound.</p>
    </section>
  );
}
