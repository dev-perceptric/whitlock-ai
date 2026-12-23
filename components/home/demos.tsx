import { CalendarDays, Check, FileText, Flag, Search, Table2, Workflow } from "lucide-react";
import type { ReactNode } from "react";
import type { FeatureId } from "./cast";

/** Small pictures of the product at work on made-up files. Rows arrive in turn while their panel is open. */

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

const LEASES = [
  { file: "12 Harbor St.pdf", ends: "Jun 2029", leave: "Yes", page: 14 },
  { file: "88 Mill Rd.pdf", ends: "Jan 2027", leave: "No", page: 0 },
  { file: "Unit 4, Dock Ln.pdf", ends: "Sep 2031", leave: "Yes", page: 9 },
  { file: "301 Orchard Ave.pdf", ends: "Mar 2028", leave: "No", page: 0 },
  { file: "7 Station Sq.pdf", ends: "Dec 2026", leave: "Yes", page: 22 },
];

function Tables() {
  return (
    <>
      <Bar icon={<Table2 size={15} />} title="Lease review" note="40 files" />
      <div className="d-cells d-head"><span>File</span><span>Ends</span><span>Can the landlord leave early?</span></div>
      {LEASES.map((l, i) => (
        <Row key={l.file} i={i} className="d-cells">
          <span className="d-name">{l.file}</span>
          <span>{l.ends}</span>
          <span>{l.page ? <><mark>{l.leave}</mark> <small>page {l.page}</small></> : l.leave}</span>
        </Row>
      ))}
    </>
  );
}

const STEPS = [
  { title: "Key terms", text: "Two-year term, New York law, no non-solicit." },
  { title: "Risks and suggested edits", text: "One high risk: section 6 has no end date." },
];

function Steps() {
  return (
    <>
      <Bar icon={<Workflow size={15} />} title="NDA review" note="2 steps" />
      <Row i={0} className="d-file d-input"><FileText size={14} /> Northwind NDA.docx</Row>
      {STEPS.map((s, i) => (
        <Row key={s.title} i={1.5 + i * 2} className="d-step">
          <Check size={16} />
          <span><b>{s.title}</b><small>{s.text}</small></span>
        </Row>
      ))}
      <Row i={5.5} className="d-source">
        <span className="d-file">Suggested edit, section 6</span>
        <p>
          The duty of confidence lasts <del>forever</del> <ins>for three years after this agreement ends</ins>.
        </p>
      </Row>
    </>
  );
}

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

const VISITS = [
  { when: "Mar 2", who: "Harbor Emergency Dept.", what: "Lumbar strain. X-ray clear.", cost: 4180 },
  { when: "Mar 9", who: "Dr. Osei, primary care", what: "Pain still 6 out of 10.", cost: 310 },
  { when: "", who: "41 days with no visits", what: "", cost: 0 },
  { when: "Apr 19", who: "Bayside Orthopedics", what: "Pain down the left leg. MRI ordered.", cost: 420 },
];

const TOTAL = VISITS.reduce((sum, v) => sum + v.cost, 0);

function Injury() {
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
      <Row i={5} className="d-done"><Flag size={15} /> 3 records missing, request letters drafted</Row>
      <Row i={6.5} className="d-done hot"><Check size={15} /> Demand letter drafted, ready for you to read</Row>
    </>
  );
}

export const DEMOS: Record<FeatureId, { label: string; view: () => ReactNode }> = {
  assistant: { label: "A question about back pain, the answer, and the page of the record it came from with the words highlighted.", view: Ask },
  tables: { label: "A table of leases with the end date of each one, and whether the landlord can leave early, with page numbers.", view: Tables },
  workflows: { label: "An NDA review with two finished steps, key terms and risks, and a suggested edit to section 6.", view: Steps },
  injury: { label: "A timeline of three medical visits with costs and a gap of 41 days, then notes that the request letters and the demand letter are drafted.", view: Injury },
};
