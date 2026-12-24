"use client";

import { CalendarDays, Check, FileWarning, Mail, Receipt } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Source, type Quote } from "./Source";

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

type Visit = { when: string; who: string; what: string; cost: number; gap?: string; source: Quote };

const VISITS: Visit[] = [
  { when: "Mar 2", who: "Harbor Emergency Dept.", what: "Lumbar strain. X-ray clear.", cost: 4180, source: { file: "Harbor ER records.pdf", page: 2, before: "Restrained driver, rear-ended at a red light. Arrived by ambulance.", quote: "Reports low back pain, 7 out of 10, since the collision this morning.", after: "No loss of consciousness. X-ray shows no fracture." } },
  { when: "Mar 9", who: "Dr. Osei, primary care", what: "Pain still 6 out of 10. Off work.", cost: 310, source: { file: "Osei notes.pdf", page: 1, before: "Follow-up after a car accident on March 2.", quote: "Pain remains 6 out of 10. Unable to return to warehouse duties.", after: "Continue rest and medication. Refer to orthopedics." } },
  { when: "Apr 19", who: "Bayside Orthopedics", what: "Pain down the left leg. MRI ordered.", cost: 420, gap: "41 days with no visits", source: { file: "Bayside chart.pdf", page: 5, before: "First available appointment.", quote: "Pain now radiates down the left leg to the calf.", after: "Straight leg raise positive on the left. MRI ordered." } },
  { when: "Apr 28", who: "Desert Imaging", what: "MRI shows a disc herniation at L4-L5.", cost: 2150, source: { file: "MRI report.pdf", page: 1, before: "MRI lumbar spine without contrast.", quote: "Left-sided disc herniation at L4-L5 with contact on the nerve root.", after: "No fracture. No other significant finding." } },
  { when: "May 6", who: "Canyon Physical Therapy", what: "12 visits, through June 24.", cost: 1920, source: { file: "Canyon billing.pdf", page: 3, before: "Dates of service May 6 to June 24.", quote: "12 visits billed at $160 each.", after: "Balance due $1,920." } },
  { when: "Jul 8", who: "Bayside Orthopedics", what: "Steroid injection at L4-L5.", cost: 3400, source: { file: "Bayside chart.pdf", page: 11, before: "Therapy gave partial relief.", quote: "Epidural steroid injection performed at L4-L5.", after: "Patient tolerated the procedure well." } },
];
const TOTAL = VISITS.reduce((sum, v) => sum + v.cost, 0);
const BILLS = [...new Set(VISITS.map((v) => v.who))].map((who) => {
  const seen = VISITS.map((v, i) => ({ ...v, i })).filter((v) => v.who === who);
  return { who, first: seen[0].i, when: seen.map((v) => v.when).join(", "), cost: seen.reduce((sum, v) => sum + v.cost, 0) };
});
const MISSING = [
  { what: "Ambulance bill", why: "The ER notes say she arrived by ambulance", first: 0, state: "Letter drafted" },
  { what: "Physical therapy notes", why: "There’s a bill for 12 visits, but no notes", first: 4, state: "Sent, reply due Aug 14" },
];
const CASE = [
  ["State", "Arizona"],
  ["Last day to file", "Mar 2, 2028"],
  ["Policy limit", "$100,000"],
  ["Total billed", usd(TOTAL)],
];
const TABS: { name: string; icon: ReactNode }[] = [
  { name: "Timeline", icon: <CalendarDays size={15} aria-hidden /> },
  { name: "Bills", icon: <Receipt size={15} aria-hidden /> },
  { name: "Missing records", icon: <FileWarning size={15} aria-hidden /> },
  { name: "Demand letter", icon: <Mail size={15} aria-hidden /> },
];

/** One made-up injury case, from the timeline to the letter. Every fact opens the record it came from. */
export function InjuryDemo() {
  const [tab, setTab] = useState(0);
  const [at, setAt] = useState(0);
  const [ok, setOk] = useState<Record<string, boolean>>({});
  const row = (i: number, body: ReactNode, key: string) => (
    <button key={key} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{body}</button>
  );
  const cite = (i: number) => <button type="button" className="i-cite" aria-pressed={i === at} aria-label={`Source ${i + 1}`} onClick={() => setAt(i)}>{i + 1}</button>;
  const section = (title: string, body: ReactNode) => (
    <section key={title}>
      <div><b>{title}</b><button type="button" aria-pressed={Boolean(ok[title])} onClick={() => setOk({ ...ok, [title]: !ok[title] })}><Check size={14} aria-hidden /> {ok[title] ? "Approved" : "Approve"}</button></div>
      <p>{body}</p>
    </section>
  );
  const views = [
    <div className="i-rows" key="time">
      {VISITS.map((v, i) => (
        <div key={v.when}>
          {v.gap && <p className="i-gap">{v.gap}</p>}
          {row(i, <><span>{v.when}</span><span><b>{v.who}</b><small>{v.what}</small></span><b>{usd(v.cost)}</b></>, v.when)}
        </div>
      ))}
    </div>,
    <div className="i-rows i-bills" key="bills">
      {BILLS.map((b) => row(b.first, <><span><b>{b.who}</b><small>{b.when}</small></span><b>{usd(b.cost)}</b></>, b.who))}
      <p><b>Total billed</b><b>{usd(TOTAL)}</b></p>
    </div>,
    <div className="i-rows i-miss" key="miss">
      {MISSING.map((m) => row(m.first, <><FileWarning size={18} aria-hidden /><span><b>{m.what}</b><small>{m.why}</small></span><i>{m.state}</i></>, m.what))}
      <p>Whitlock writes the request letters and keeps track of the replies. You send them.</p>
    </div>,
    <div className="i-letter" key="letter">
      {section("Injuries and treatment", <>Ms. Reyes went to Harbor Emergency on March 2 with low back pain she rated 7 out of 10 {cite(0)}. A week later she still couldn’t return to work {cite(1)}. By April the pain had spread down her left leg {cite(2)}, and an MRI showed a disc herniation at L4-L5 {cite(3)}. After 12 therapy visits {cite(4)}, she needed a steroid injection {cite(5)}.</>)}
      {section("Medical specials", <>Her treatment to date comes to {usd(TOTAL)}, from {BILLS.length} providers.</>)}
      {section("Demand", <>We ask that your insured’s policy pay $95,000 to settle this claim.</>)}
    </div>,
  ];
  return (
    <div className="w-win i-demo" role="group" aria-label="Example injury case with a made-up client">
      <div className="a-bar"><b>Reyes v. Coastal Freight</b><span>Car accident, Mar 2, 2026</span></div>
      <dl className="i-case">{CASE.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <div className="i-tabs">
        {TABS.map((t, i) => <button key={t.name} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>{t.icon}{t.name}</button>)}
      </div>
      <div className="i-split">
        <div className="i-view" key={tab}>{views[tab]}</div>
        <div className="i-source" aria-live="polite">
          <small>Where this came from</small>
          <Source {...VISITS[at].source} />
        </div>
      </div>
    </div>
  );
}
