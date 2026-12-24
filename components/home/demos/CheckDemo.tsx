"use client";

import { Check, CircleHelp, X } from "lucide-react";
import { useState } from "react";

type Tone = "good" | "unsure" | "bad";
const CITED: { name: string; status: string; tone: Tone; claim: string; why: string }[] = [
  { name: "Adler v. Finch Supply", status: "Supports the sentence", tone: "good", claim: "A driver who is on the phone may be found negligent.", why: "The court said the same thing about a delivery driver on a hands-free call." },
  { name: "Osgood v. Pell Transport", status: "Partly supports", tone: "unsure", claim: "An employer is always responsible for a driver’s calls.", why: "The court held the employer responsible because the call was about work. It didn’t say “always.”" },
  { name: "Brandt v. Colley Mills", status: "Name does not match", tone: "bad", claim: "Following too closely is evidence of fault.", why: "The citation leads to a different case, Grant v. Colley Mills. It may be a typing mistake." },
  { name: "Marlow v. Tate Holdings", status: "Not found", tone: "bad", claim: "Damages may include future lost wages.", why: "No case matches this citation. Please check it by hand before you file." },
];
const ICON = { good: Check, unsure: CircleHelp, bad: X };

/** A citation check on a brief. Open a case to see why it passed or didn't. */
export function CheckDemo() {
  const [on, setOn] = useState(1);
  return (
    <div className="w-win c-demo" role="group" aria-label="Example citation check with made-up cases">
      <div className="a-bar"><b>Citation check</b><span>Marsh brief.docx</span></div>
      <ul>
        {CITED.map((c, i) => {
          const Icon = ICON[c.tone];
          return (
            <li key={c.name} data-tone={c.tone}>
              <button type="button" aria-expanded={i === on} onClick={() => setOn(i)}><i><Icon size={14} aria-hidden /></i><b>{c.name}</b><span>{c.status}</span></button>
              {i === on && <div><p>“{c.claim}”</p><p>{c.why}</p></div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
