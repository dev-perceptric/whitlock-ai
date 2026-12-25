"use client";

import { Users } from "lucide-react";
import { useState } from "react";
import { Source, type Quote } from "@/components/home/demos/Source";

const EVENTS = [
  { when: "Jan 8", who: "Marsh", what: "Reports soft brakes" },
  { when: "Jan 9", who: "Doyle", what: "Defers the repair" },
  { when: "Jan 12", who: "Marsh", what: "Crash on Mill Road" },
  { when: "Jan 15", who: "Keller", what: "Reads the repair log" },
];
const PEOPLE = ["Marsh", "Doyle", "Keller"];
type Ask = { ask: string; who: string; answer: string; sure: string; source: Quote };
const ASKS: Ask[] = [
  { ask: "When did Doyle know about the brakes?", who: "Doyle", answer: "By January 9, three days before the crash.", sure: "High confidence", source: { file: "Email to the yard", page: 1, before: "From R. Doyle, Jan 9.", quote: "Marsh says the brakes are soft. It can wait until Monday." } },
  { ask: "Did Keller know before the crash?", who: "Keller", answer: "The file contains no evidence of this. The first reference is January 15.", sure: "Moderate confidence", source: { file: "Meeting notes", page: 2, before: "Jan 15.", quote: "Keller reviewed the repair log for the first time." } },
];

/** Who knew what, and when: pick a person to see their events, or ask and open the earliest file that shows it. */
export function KnewDemo() {
  const [who, setWho] = useState<string | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const asked = at === null ? null : ASKS[at];
  return (
    <div className="w-win n-demo" role="group" aria-label="Example facts from a crash case">
      <div className="a-bar"><Users size={16} aria-hidden /><b>Facts: Marsh crash</b><span>4 events</span></div>
      <div className="i-split">
        <div>
          <div className="i-tabs n-who">{PEOPLE.map((p) => <button key={p} type="button" aria-pressed={who === p} onClick={() => setWho(who === p ? null : p)}>{p}</button>)}</div>
          <ol className="n-line">
            {EVENTS.map((e) => <li key={e.when} data-dim={(who && who !== e.who) || undefined}><i>{e.when}</i><span><b>{e.what}</b>{e.who}</span></li>)}
          </ol>
        </div>
        <div className="i-source n-ask">
          {ASKS.map((a, i) => <button key={a.ask} type="button" aria-pressed={at === i} onClick={() => { setAt(i); setWho(a.who); }}>{a.ask}</button>)}
          <div aria-live="polite">
            {asked ? <div key={asked.ask} className="n-answer"><p><b>{asked.answer}</b> <em data-sure={asked.sure === "High confidence" || undefined}>{asked.sure}</em></p><Source {...asked.source} /></div> : <p className="n-hint">Select a question to view the earliest supporting document.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
