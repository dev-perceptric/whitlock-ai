import { Bell, CalendarDays, Check, FileText, Flag, Minus, Search, X } from "lucide-react";
import type { ReactNode } from "react";
import type { JobId } from "./cast";

/** Small pictures of the product at work on one made-up case. Rows arrive in turn while their panel is open. */

const Row = ({ i, className = "", children }: { i: number; className?: string; children: ReactNode }) => (
  <div className={`d-in ${className}`} style={{ animationDelay: `${0.35 + i * 0.32}s` }}>
    {children}
  </div>
);
const Bar = ({ icon, title, note }: { icon: ReactNode; title: string; note: string }) => (
  <div className="d-bar">
    {icon}
    <b>{title}</b>
    <span>{note}</span>
  </div>
);

function Ask() {
  return (
    <>
      <Bar icon={<Search size={15} />} title="Reyes v. Coastal Freight" note="4 files" />
      <Row i={0} className="d-ask">When did Ms. Reyes first report back pain?</Row>
      <Row i={2} className="d-answer">
        At the emergency room, on the day of the crash. She rated it 7 out of 10. <span className="d-cite">1</span>
      </Row>
      <Row i={4} className="d-source">
        <span className="d-file"><FileText size={14} /> Harbor ER records.pdf, page 2</span>
        <p>
          Restrained driver, rear-ended at a red light. <mark>Reports low back pain, 7 out of 10, since the collision this morning.</mark> No loss of consciousness.
        </p>
      </Row>
    </>
  );
}

const BILLS = [
  { who: "Harbor Emergency Dept.", amount: 4180, cite: 1 },
  { who: "Dr. Osei, primary care", amount: 310, cite: 4 },
  { who: "Bayside Orthopedics", amount: 420, cite: 6 },
  { who: "Lakeview Imaging", amount: 1950, cite: 7 },
];
const TOTAL = BILLS.reduce((sum, b) => sum + b.amount, 0);
const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

function Demand() {
  return (
    <>
      <Bar icon={<FileText size={15} />} title="Demand letter" note="Section 3 of 5" />
      <div className="d-letter">
        <Row i={0}>
          <b>Medical specials</b>
          <p>Ms. Reyes&rsquo;s care to date has been billed at {usd(TOTAL)}.</p>
        </Row>
        {BILLS.map((b, i) => (
          <Row key={b.who} i={i + 1} className="d-line">
            <span>{b.who}</span>
            <span className="d-cite">{b.cite}</span>
            <span className="d-num">{usd(b.amount)}</span>
          </Row>
        ))}
        <Row i={6} className="d-line d-total">
          <span>Total billed</span>
          <span />
          <span className="d-num">{usd(TOTAL)}</span>
        </Row>
        <Row i={8}>
          <p>She also missed work: <mark>[CONFIRM: wage loss]</mark></p>
        </Row>
      </div>
    </>
  );
}

const DATES = [
  { day: "12", month: "Jun", what: "Records reply due", who: "Bayside Physical Therapy", tag: "7 days" },
  { day: "26", month: "Jun", what: "Records reply due", who: "Lakeview Imaging", tag: "21 days" },
  { day: "2", month: "Mar", what: "Limitations date, 2028", who: "Entered by A. Kim", tag: "On watch" },
];

function Dates() {
  return (
    <>
      <Bar icon={<CalendarDays size={15} />} title="Key dates" note="All matters" />
      {DATES.map((d, i) => (
        <Row key={d.what + d.day} i={i} className="d-date">
          <span className="d-day"><b>{d.day}</b>{d.month}</span>
          <span><b>{d.what}</b><small>{d.who}</small></span>
          <span className={i ? "d-tag" : "d-tag hot"}>{d.tag}</span>
        </Row>
      ))}
      <Row i={4} className="d-bell">
        <Bell size={15} />
        <span>Reminders before the limitations date</span>
        <span className="d-days">{[180, 90, 30, 7].map((n) => <i key={n}>{n}</i>)} days</span>
      </Row>
    </>
  );
}

const RULES = [
  { clause: "Governing law", status: "Meets", icon: <Check size={14} /> },
  { clause: "Confidentiality, 3 years", status: "Meets", icon: <Check size={14} /> },
  { clause: "Payment in 45 days", status: "Fallback", icon: <Minus size={14} /> },
  { clause: "Limit on liability", status: "Fails", icon: <X size={14} /> },
];

function Playbook() {
  return (
    <>
      <Bar icon={<FileText size={15} />} title="Supply agreement.docx" note="Vendor playbook" />
      {RULES.map((r, i) => (
        <Row key={r.clause} i={i} className={`d-rule ${r.status.toLowerCase()}`}>
          <span>{r.clause}</span>
          <span className="d-status">{r.icon}{r.status}</span>
        </Row>
      ))}
      <Row i={5} className="d-source">
        <span className="d-file">Suggested edit</span>
        <p>
          Supplier&rsquo;s liability is <del>unlimited</del> <ins>limited to the fees paid in the last 12 months</ins>.
        </p>
      </Row>
    </>
  );
}

const MISSING = [
  { what: "Physical therapy records", why: "Referred on Mar 2, and no visits in the file", page: "Harbor ER, page 3" },
  { what: "MRI result", why: "Scan on May 1 with no report", page: "Bayside, page 1" },
  { what: "Pages 4 and 5 of 9", why: "The page numbers skip", page: "Harbor ER, page 3" },
];

function Missing() {
  return (
    <>
      <Bar icon={<Flag size={15} />} title="What’s missing" note="3 to settle" />
      {MISSING.map((m, i) => (
        <Row key={m.what} i={i * 1.4} className="d-miss">
          <span><b>{m.what}</b><small>{m.why}</small></span>
          <span className="d-page">{m.page}</span>
        </Row>
      ))}
      <Row i={5.5} className="d-done">
        <Check size={15} /> 3 request letters drafted, ready for you to read
      </Row>
    </>
  );
}

const VISITS = [
  { when: "Mar 2", who: "Harbor Emergency Dept.", what: "Lumbar strain. X-ray clear.", cost: 4180 },
  { when: "Mar 9", who: "Dr. Osei, primary care", what: "Pain still 6 out of 10.", cost: 310 },
  { when: "", who: "41 days with no visits", what: "", cost: 0 },
  { when: "Apr 19", who: "Bayside Orthopedics", what: "Pain down the left leg. MRI ordered.", cost: 420 },
  { when: "May 1", who: "Lakeview Imaging", what: "MRI of the lower back.", cost: 1950 },
];

function Timeline() {
  return (
    <>
      <Bar icon={<CalendarDays size={15} />} title="Medical timeline" note={`${usd(TOTAL)} billed`} />
      <div className="d-time">
        {VISITS.map((v, i) => (
          <Row key={v.who} i={i} className={v.when ? "d-visit" : "d-visit d-gap"}>
            <span className="d-when">{v.when}</span>
            <span><b>{v.who}</b>{v.what && <small>{v.what}</small>}</span>
            {v.cost > 0 && <span className="d-num">{usd(v.cost)}</span>}
          </Row>
        ))}
      </div>
    </>
  );
}

export const DEMOS: Record<JobId, { label: string; view: () => ReactNode }> = {
  playbook: { label: "A supply agreement checked against a playbook: two clauses meet the rules, one uses the fallback, one fails and has a suggested edit.", view: Playbook },
  missing: { label: "A list of three missing records, each with the reason and the page that points to it.", view: Missing },
  timeline: { label: `A timeline of four medical visits with costs, and a gap of 41 days marked between two of them.`, view: Timeline },
  ask: { label: "A question about back pain, the answer, and the page of the record it came from with the words highlighted.", view: Ask },
  demand: { label: "The medical bills section of a demand letter, with a citation for each bill and a note where wage loss needs confirming.", view: Demand },
  dates: { label: "A list of key dates with reminders 180, 90, 30 and 7 days before the limitations date.", view: Dates },
};
