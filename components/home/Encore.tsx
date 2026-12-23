"use client";

import Link from "next/link";
import { useRef } from "react";
import { CAST } from "./cast";
import { Person } from "./Person";
import { useSeen } from "./useSeen";

/** Everyone comes back for the last scene and is at work at once. */
export function Encore() {
  const box = useRef<HTMLElement>(null);
  const seen = useSeen(box, 0.45);
  return (
    <section className="h-encore" ref={box}>
      <h2>They did it all by hand.</h2>
      <p>You have a full caseload, so try handing some of it over. Start with one made-up case and see what comes back.</p>
      <Link href="/signup" className="h-btn">Start free trial</Link>
      <div className="h-bow">
        {CAST.map((c) => <Person key={c.id} who={c} on={seen} />)}
      </div>
    </section>
  );
}
