"use client";

import { useEffect, useRef } from "react";
import type { Actor } from "@/lib/hairline/props";
import type { CastMember } from "./cast";

/** A real photo standing at a bench drawn in Hairline. The object on the bench does its job while `on`. */
export function Person({ who, on }: { who: CastMember; on: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  const actor = useRef<Actor | null>(null);
  const wanted = useRef(on);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let gone = false;
    void import("@/lib/hairline/props").then(({ mountProp }) => {
      if (gone) return;
      actor.current = mountProp(who.prop, el);
      actor.current.act(wanted.current);
    });
    return () => {
      gone = true;
      actor.current?.destroy();
      actor.current = null;
    };
  }, [who.prop]);

  useEffect(() => {
    wanted.current = on;
    actor.current?.act(on);
  }, [on]);

  return (
    <span className="person" data-on={on || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed */}
      <img src={who.photo.src} width={who.photo.width} height={who.photo.height} alt="" draggable={false} />
      <span className="bench" ref={box} aria-hidden="true" />
    </span>
  );
}
