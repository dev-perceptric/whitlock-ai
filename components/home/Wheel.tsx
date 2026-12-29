"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";

/** How far through the window the list starts and stops turning, from the bottom. */
const FROM = 0.25;
const TO = 0.85;

/** A list of names that turns as the page scrolls. The one in the middle is dark and the rest fade out. */
export function Wheel({ items }: { items: { name: string; href: string }[] }) {
  const box = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(Math.floor(items.length / 2));

  useEffect(() => {
    let frame = 0;
    const turn = () => {
      frame = 0;
      if (!box.current) return;
      const { top, height } = box.current.getBoundingClientRect();
      const up = (innerHeight - (top + height / 2)) / innerHeight;
      const share = Math.min(1, Math.max(0, (up - FROM) / (TO - FROM)));
      setAt(Math.round(share * (items.length - 1)));
    };
    const ask = () => { frame ||= requestAnimationFrame(turn); };
    turn();
    addEventListener("scroll", ask, { passive: true });
    addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", ask);
      removeEventListener("resize", ask);
    };
  }, [items.length]);

  return (
    <ul className="f-wheel" ref={box}>
      {items.map((item, i) => (
        <li key={item.href} style={{ "--off": i - at, "--far": Math.abs(i - at) } as CSSProperties} data-on={i === at || undefined}>
          <Link href={item.href} onFocus={() => setAt(i)}>{item.name}</Link>
        </li>
      ))}
    </ul>
  );
}
