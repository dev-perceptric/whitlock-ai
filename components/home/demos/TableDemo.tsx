"use client";

import { FileText, Plus, Table2 } from "lucide-react";
import { useState } from "react";
import { useSteps } from "./useSteps";

type Cell = [answer: string, page: number, quote: string];
type Lease = { file: string; ends: string; leave: Cell; heat: Cell };

const LEASES: Lease[] = [
  { file: "12 Harbor St.pdf", ends: "Jun 30, 2029", leave: ["Yes", 14, "Landlord may end this Lease on 180 days’ notice if it plans to rebuild."], heat: ["Tenant", 6, "Tenant shall pay for all repairs to the heating and cooling system."] },
  { file: "88 Mill Rd.pdf", ends: "Jan 31, 2027", leave: ["No", 9, "Landlord has no right to end this Lease before the Expiration Date."], heat: ["Landlord", 11, "Landlord shall maintain the building systems at its own cost."] },
  { file: "Unit 4, Dock Ln.pdf", ends: "Sep 30, 2031", leave: ["Yes", 9, "Landlord may end this Lease after the fifth year on 12 months’ notice."], heat: ["Shared", 13, "The parties shall split the cost of replacing any building system."] },
  { file: "301 Orchard Ave.pdf", ends: "Mar 31, 2028", leave: ["No", 7, "Neither party may end this Lease early, except for default."], heat: ["Tenant", 8, "Tenant shall keep all systems serving the Premises in good repair."] },
  { file: "7 Station Sq.pdf", ends: "Dec 31, 2026", leave: ["Yes", 22, "Landlord may end this Lease if the building is sold."], heat: ["Landlord", 17, "Landlord is responsible for heating, cooling and plumbing."] },
];
const ASKS = [
  { key: "leave", text: "Can the landlord end it early?" },
  { key: "heat", text: "Who pays for heating repairs?" },
] as const;

/** Add a question as a column and every lease answers it. Click an answer for its quote. */
export function TableDemo() {
  const [ask, setAsk] = useState(0);
  const [open, setOpen] = useState(0);
  const { box, step, done, restart } = useSteps(LEASES.length);
  const { key, text } = ASKS[ask];
  const add = (i: number) => {
    setAsk(i);
    setOpen(0);
    restart();
  };
  const [, page, quote] = LEASES[open][key];
  return (
    <div className="w-win t-demo" ref={box} role="group" aria-label="Example review table with made-up leases">
      <div className="a-bar"><Table2 size={15} aria-hidden /><b>Lease review</b><span>40 files</span></div>
      <div className="t-asks">
        <span>Add a column:</span>
        {ASKS.map((a, i) => (
          <button key={a.key} type="button" aria-pressed={i === ask} onClick={() => add(i)}><Plus size={14} aria-hidden />{a.text}</button>
        ))}
      </div>
      <div className="t-scroll">
        <table>
          <thead><tr><th>Document</th><th>End date</th><th>{text}</th></tr></thead>
          <tbody>
            {LEASES.map((l, i) => (
              <tr key={l.file}>
                <td><FileText size={14} aria-hidden /> {l.file}</td>
                <td>{l.ends}</td>
                <td>
                  {i < step ? (
                    <button key={key} type="button" aria-pressed={done && i === open} onClick={() => setOpen(i)}><b>{l[key][0]}</b> page {l[key][1]}</button>
                  ) : (
                    <span className="t-wait">Reading...</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="t-quote" data-on={done || undefined}><b>{LEASES[open].file}, page {page}</b><mark>{quote}</mark></p>
    </div>
  );
}
