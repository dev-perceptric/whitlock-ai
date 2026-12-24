"use client";

import { useRef } from "react";
import { FEATURES } from "./cast";
import { Person } from "./Person";
import { useSeen } from "./useSeen";

type EncoreProps = { signup: string; title?: string; text?: string };

/** Everyone comes back for the last scene and is at work at once. */
export function Encore({ signup, title = "Your first files are ready", text = "A new account comes with three made-up contracts and a finished review table. Open one, click an answer and see the page behind it. We’d love to show you around." }: EncoreProps) {
  const box = useRef<HTMLElement>(null);
  const seen = useSeen(box, 0.45);
  return (
    <section className="h-encore" ref={box}>
      <h2>{title}</h2>
      <p>{text}</p>
      <a href={signup} className="h-btn">Start free trial</a>
      <div className="h-bow">
        {FEATURES.map((c) => <Person key={c.id} who={c} on={seen} />)}
      </div>
    </section>
  );
}
