"use client";

import Link from "next/link";
import { useRef } from "react";
import { FEATURES } from "./cast";
import { Person } from "./Person";
import { useSeen } from "./useSeen";

/** Everyone comes back for the last scene and is at work at once. */
export function Encore() {
  const box = useRef<HTMLElement>(null);
  const seen = useSeen(box, 0.45);
  return (
    <section className="h-encore" ref={box}>
      <h2>Try it on one file.</h2>
      <p>You have a full caseload, so try handing some of it over. Start with one made-up case and see what comes back.</p>
      <Link href="/signup" className="h-btn">Start free trial</Link>
      <div className="h-bow">
        {FEATURES.map((c) => <Person key={c.id} who={c} on={seen} />)}
      </div>
    </section>
  );
}
