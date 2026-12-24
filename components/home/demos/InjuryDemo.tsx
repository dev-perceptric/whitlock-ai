"use client";

import { CalendarDays, FileWarning, Mail } from "lucide-react";
import { useState, type ReactNode } from "react";

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;
const VISITS = [
  { when: "Mar 2", who: "Harbor Emergency Dept.", what: "Lumbar strain. X-ray clear.", page: "ER records, page 2", cost: 4180 },
  { when: "Mar 9", who: "Dr. Osei, primary care", what: "Pain still 6 out of 10.", page: "Osei notes, page 1", cost: 310 },
  { when: "Apr 19", who: "Bayside Orthopedics", what: "Pain down the left leg. MRI ordered.", page: "Bayside chart, page 5", cost: 420 },
];
const TOTAL = VISITS.reduce((sum, v) => sum + v.cost, 0);
const MISSING = [
  { what: "MRI report", why: "Ordered by Bayside Orthopedics on Apr 19" },
  { what: "Ambulance bill", why: "The ER notes say she arrived by ambulance" },
];

const Timeline = () => (
  <ul className="i-time">
    {VISITS.map((v) => (
      <li key={v.who}>
        <span>{v.when}</span>
        <div><b>{v.who}</b><p>{v.what}</p><small>{v.page}</small></div>
        <b>{usd(v.cost)}</b>
      </li>
    ))}
    <li className="i-sum"><span /><b>Total billed</b><b>{usd(TOTAL)}</b></li>
  </ul>
);

const Missing = () => (
  <ul className="i-miss">
    {MISSING.map((m) => (
      <li key={m.what}><FileWarning size={18} aria-hidden /><div><b>{m.what}</b><p>{m.why}</p></div><i>Letter drafted</i></li>
    ))}
  </ul>
);

const Letter = () => (
  <div className="i-letter">
    <b>Injuries and treatment</b>
    <p>Ms. Reyes went to Harbor Emergency on March 2 with a lumbar strain <i>1</i>. A week later she still rated her pain 6 out of 10 <i>2</i>. By April 19 it had spread down her left leg, and Bayside Orthopedics ordered an MRI <i>3</i>.</p>
    <b>Medical specials</b>
    <p>Her treatment to date comes to {usd(TOTAL)}, as shown in the attached bills.</p>
  </div>
);

const VIEWS: { name: string; icon: ReactNode; view: () => ReactNode }[] = [
  { name: "Timeline", icon: <CalendarDays size={15} aria-hidden />, view: Timeline },
  { name: "Missing records", icon: <FileWarning size={15} aria-hidden />, view: Missing },
  { name: "Demand letter", icon: <Mail size={15} aria-hidden />, view: Letter },
];

/** One made-up injury case, from the timeline to the letter. */
export function InjuryDemo() {
  const [on, setOn] = useState(0);
  return (
    <div className="w-win i-demo" role="group" aria-label="Example injury case with a made-up client">
      <div className="a-bar"><b>Reyes v. Coastal Freight</b></div>
      <div className="i-tabs">
        {VIEWS.map((v, i) => (
          <button key={v.name} type="button" aria-pressed={i === on} onClick={() => setOn(i)}>{v.icon}{v.name}</button>
        ))}
      </div>
      <div className="i-views">
        {VIEWS.map(({ name, view: View }, i) => (
          <div key={name} data-on={i === on || undefined} inert={i !== on}><View /></div>
        ))}
      </div>
    </div>
  );
}
