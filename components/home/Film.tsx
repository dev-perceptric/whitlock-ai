"use client";

import { CalendarClock, FilePen, FileSearch, ListChecks, MessageSquareText, Table2 } from "lucide-react";
import { useRef, useState } from "react";

const VIDEO_ID = "demo-video";
/** Where each part of the video starts, in seconds. */
const STEPS = [
  { at: 0, name: "Ask", icon: MessageSquareText },
  { at: 8.7, name: "Source", icon: FileSearch },
  { at: 11.3, name: "Compare", icon: Table2 },
  { at: 17.7, name: "Draft", icon: FilePen },
  { at: 22.8, name: "Review", icon: ListChecks },
  { at: 28.6, name: "Key dates", icon: CalendarClock },
];
/** Each part fades in, so a jump lands just after its start. */
const FADE = 0.3;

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
  // The browser's controls darken the picture, so they wait until the video has started.
  const [started, setStarted] = useState(false);
  // The cover stays until the first moving picture is there.
  const [moving, setMoving] = useState(false);
  const follow = () => {
    const now = video.current?.currentTime ?? 0;
    setStep(now > 0 ? STEPS.filter((s) => s.at <= now).length - 1 : -1);
  };
  const jump = (at: number) => {
    if (!video.current) return;
    setStep(STEPS.findIndex((s) => s.at === at));
    video.current.currentTime = at && at + FADE;
    play(video.current);
  };
  const start = () => {
    // The button goes away, so the keyboard moves to the video.
    video.current?.focus({ preventScroll: true });
    setStarted(true);
    jump(0);
  };
  return (
    <section className="f-film" aria-label="Product demo">
      <div className="f-screen">
        <video
          id={VIDEO_ID}
          ref={video}
          controls={started}
          tabIndex={started ? undefined : -1}
          playsInline
          preload="metadata"
          width={1920}
          height={1200}
          aria-label="The Whitlock app in use, without sound: a question about vendor contracts and its source, a table that compares them, a draft for court, a contract review and the key dates."
          onPlay={() => setStarted(true)}
          onPlaying={() => setMoving(true)}
          onTimeUpdate={follow}
          onSeeked={follow}
        >
          <source media="(max-width: 720px)" src="/home/app-demo-phone.mp4" type="video/mp4" />
          <source src="/home/app-demo.mp4" type="video/mp4" />
        </video>
        {!moving && (
          <picture>
            <source media="(max-width: 720px)" srcSet="/home/app-demo-phone.webp" />
            {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed */}
            <img src="/home/app-demo.webp" alt="" width={1920} height={1200} />
          </picture>
        )}
        {!started && (
          <button type="button" className="f-play" aria-label="Play the product demo" onClick={start}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" /></svg>
          </button>
        )}
      </div>
      <ol>
        {STEPS.map(({ at, name, icon: Icon }, i) => (
          <li key={name}>
            <button type="button" onClick={() => jump(at)} aria-current={i === step ? "step" : undefined}><Icon size={19} aria-hidden />{name}</button>
          </li>
        ))}
      </ol>
    </section>
  );
}
