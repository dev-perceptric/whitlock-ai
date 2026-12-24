"use client";

import { Check, Download, FileText, Flag, Plus, Table2 } from "lucide-react";
import type { StaticImageData } from "next/image";
import { useState } from "react";
import { Photo } from "../Photo";
import daniel from "../photos/face-daniel.webp";
import lena from "../photos/face-lena.webp";
import maya from "../photos/face-maya.webp";
import { Source } from "./Source";
import { useSteps } from "./useSteps";

type Cell = { answer: string; page: number; before: string; quote: string; after: string };
type Lease = { file: string; ends: string; rent: string; by: StaticImageData; leave: Cell; heat: Cell };
type Mark = "flagged" | "verified";

const cell = (answer: string, page: number, before: string, quote: string, after = ""): Cell => ({ answer, page, before, quote, after });

const LEASES: Lease[] = [
  {
    file: "12 Harbor St.pdf", ends: "Jun 30, 2029", rent: "$14,200", by: maya,
    leave: cell("Yes, 180 days’ notice", 14, "18.2 Redevelopment.", "Landlord may end this Lease on 180 days’ notice if it plans to rebuild.", "Tenant shall have no claim for moving costs."),
    heat: cell("Tenant", 6, "7.1 Repairs.", "Tenant shall pay for all repairs to the heating and cooling system,", "including any parts that must be replaced."),
  },
  {
    file: "88 Mill Rd.pdf", ends: "Jan 31, 2027", rent: "$8,750", by: maya,
    leave: cell("No", 9, "11. Term.", "Landlord has no right to end this Lease before the Expiration Date,", "except after an Event of Default."),
    heat: cell("Landlord", 11, "13.4 Building systems.", "Landlord shall maintain the building systems at its own cost.", "Tenant shall report any fault within five days."),
  },
  {
    file: "Unit 4, Dock Ln.pdf", ends: "Sep 30, 2031", rent: "$22,400", by: daniel,
    leave: cell("Yes, after year five", 9, "10.3 Early end.", "Landlord may end this Lease after the fifth year on 12 months’ notice.", "The notice must be in writing."),
    heat: cell("Shared", 13, "14.2 Replacement.", "The parties shall split the cost of replacing any building system.", "Each party shall pay its half within 30 days."),
  },
  {
    file: "301 Orchard Ave.pdf", ends: "Mar 31, 2028", rent: "$11,000", by: daniel,
    leave: cell("No", 7, "8. Term.", "Neither party may end this Lease early,", "except after a default that isn’t cured."),
    heat: cell("Tenant", 8, "9.1 Upkeep.", "Tenant shall keep all systems serving the Premises in good repair.", "Landlord may inspect them once a year."),
  },
  {
    file: "7 Station Sq.pdf", ends: "Dec 31, 2027", rent: "$17,900", by: lena,
    leave: cell("Yes, on a sale", 22, "26. Sale of building.", "Landlord may end this Lease if the building is sold,", "by giving notice within 60 days of closing."),
    heat: cell("Landlord", 17, "19.1 Services.", "Landlord is responsible for heating, cooling and plumbing.", "Tenant shall pay for its own electricity."),
  },
  {
    file: "45 Quarry Way.pdf", ends: "Aug 31, 2030", rent: "$9,300", by: lena,
    leave: cell("No", 12, "15. Quiet enjoyment.", "Tenant may hold the Premises for the full Term", "as long as it pays the rent."),
    heat: cell("Shared", 10, "12.2 Costs.", "Tenant shall pay repairs up to $2,500 a year, and Landlord shall pay the rest.", ""),
  },
];
const ASKS = [
  { key: "leave", text: "Can the landlord end it early?" },
  { key: "heat", text: "Who pays for heating repairs?" },
] as const;
const FILTERS = ["all", "flagged", "verified"] as const;
const FILTER_LABEL = { all: "All", flagged: "Flagged", verified: "Verified" };

/** Add a question as a column and every lease answers it. Open an answer for its quote, then flag it or mark it verified. */
export function TableDemo() {
  const [ask, setAsk] = useState(0);
  const [open, setOpen] = useState(0);
  const [marks, setMarks] = useState<Record<string, Mark | undefined>>({ "88 Mill Rd.pdf": "verified" });
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [saved, setSaved] = useState(false);
  const { box, step, done, restart } = useSteps(LEASES.length);
  const { key, text } = ASKS[ask];
  const lease = LEASES[open];
  const count = (f: (typeof FILTERS)[number]) => (f === "all" ? LEASES.length : LEASES.filter((l) => marks[l.file] === f).length);
  const add = (i: number) => {
    setAsk(i);
    setOpen(0);
    setFilter("all");
    restart();
  };
  const mark = (m: Mark) => setMarks({ ...marks, [lease.file]: marks[lease.file] === m ? undefined : m });
  return (
    <div className="w-win t-demo" ref={box} role="group" aria-label="Example review table with made-up leases">
      <div className="a-bar"><Table2 size={15} aria-hidden /><b>Lease review</b><span>{LEASES.length} files</span><button type="button" className="t-export" aria-pressed={saved} onClick={() => setSaved(true)}>{saved ? <Check size={15} aria-hidden /> : <Download size={15} aria-hidden />} {saved ? "Lease review.xlsx" : "Excel"}</button></div>
      <div className="t-asks">
        <span>Add a column</span>
        {ASKS.map((a, i) => (
          <button key={a.key} type="button" aria-pressed={i === ask} onClick={() => add(i)}><Plus size={14} aria-hidden />{a.text}</button>
        ))}
        <div role="group" aria-label="Show">
          {FILTERS.map((f) => (
            <button key={f} type="button" aria-pressed={f === filter} onClick={() => setFilter(f)}>{FILTER_LABEL[f]} {count(f)}</button>
          ))}
        </div>
      </div>
      <div className="t-split">
        <table>
          <thead><tr><th>Document</th><th>End date</th><th>Monthly rent</th><th>{text}</th><th>Reviewer</th></tr></thead>
          <tbody>
            {LEASES.map((l, i) => (filter === "all" || marks[l.file] === filter) && (
              <tr key={l.file} data-on={(done && i === open) || undefined}>
                <td><FileText size={14} aria-hidden /> {l.file}</td>
                <td>{l.ends}</td>
                <td>{l.rent}</td>
                <td>
                  {i < step ? <button key={key} type="button" aria-pressed={done && i === open} onClick={() => setOpen(i)}>{l[key].answer}</button> : <span className="t-wait">Reading...</span>}
                </td>
                <td><Photo src={l.by} alt="" />{marks[l.file] === "verified" && <Check size={16} aria-label="Verified" />}{marks[l.file] === "flagged" && <Flag size={15} aria-label="Flagged" />}</td>
              </tr>
            ))}
            {!count(filter) && <tr><td colSpan={5} className="t-none">Nothing here yet. Open an answer to flag or verify it.</td></tr>}
          </tbody>
        </table>
        <div className="t-open" data-on={done || undefined} inert={!done}>
          <small>{text}</small>
          <b>{lease[key].answer}</b>
          <Source file={lease.file} {...lease[key]} />
          <div>
            <button type="button" aria-pressed={marks[lease.file] === "verified"} onClick={() => mark("verified")}><Check size={15} aria-hidden /> {marks[lease.file] === "verified" ? "Verified" : "Mark verified"}</button>
            <button type="button" aria-pressed={marks[lease.file] === "flagged"} onClick={() => mark("flagged")}><Flag size={14} aria-hidden /> {marks[lease.file] === "flagged" ? "Flagged" : "Flag"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
