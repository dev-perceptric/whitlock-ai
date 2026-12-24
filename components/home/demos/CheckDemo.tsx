"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";

const CITED = [
  { name: "Adler v. Finch Supply", status: "Supports it", good: true, why: "The court said the same thing about a driver on a call." },
  { name: "Brandt v. Colley Mills", status: "Wrong name", good: false, why: "This citation leads to Grant v. Colley Mills." },
  { name: "Marlow v. Tate Holdings", status: "Not found", good: false, why: "No case matches this citation. Please check it by hand." },
];

/** A citation check on a brief. Open a case to see why it passed or didn't. */
export function CheckDemo() {
  const [on, setOn] = useState(0);
  return (
    <ul className="w-win c-demo" aria-label="Example citation check with made-up cases">
      {CITED.map((c, i) => (
        <li key={c.name} data-good={c.good || undefined}>
          <button type="button" aria-expanded={i === on} onClick={() => setOn(i)}><i>{c.good ? <Check size={16} aria-hidden /> : <X size={16} aria-hidden />}</i><b>{c.name}</b><span>{c.status}</span></button>
          {i === on && <p>{c.why}</p>}
        </li>
      ))}
    </ul>
  );
}
