"use client";

import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Player, type Frame } from "./Player";

type Item = { name: string; icon: ReactNode; frames: Frame[]; text?: string; href?: string };

export function DemoPicker({ items, label }: { items: Item[]; label: string }) {
  const [on, setOn] = useState(0);
  const { frames, text, href, name } = items[on];
  // Three, five or six fit in one row and eight in two, so no button is left on a row of its own.
  const inRow = { 3: 3, 5: 5, 6: 6, 8: 4 }[items.length];
  return (
    <>
      <div className="ad-pick" role="group" aria-label={label} data-even={inRow} style={{ "--in-row": inRow } as CSSProperties}>
        {items.map((j, i) => <button key={j.name} type="button" aria-pressed={i === on} onClick={() => setOn(i)}>{j.icon}{j.name}</button>)}
      </div>
      <Player key={on} frames={frames} />
      {text && href && <p className="ad-about">{text} <Link href={href}>Learn more<span className="f-hidden"> about {name.toLowerCase()}</span></Link></p>}
    </>
  );
}
