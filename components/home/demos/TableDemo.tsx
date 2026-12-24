"use client";

import { Check, Download, FileText, Plus } from "lucide-react";
import { useState } from "react";
import { Source } from "./Source";
import { useSteps } from "./useSteps";

type Cell = { answer: string; page: number; quote: string };
type Lease = { file: string; ends: string; leave: Cell; heat: Cell };

const LEASES: Lease[] = [
  {
    file: "12 Harbor St", ends: "2029",
    leave: { answer: "Yes", page: 14, quote: "Landlord may end this Lease on 180 days’ notice if it plans to rebuild." },
    heat: { answer: "Tenant", page: 6, quote: "Tenant shall pay for all repairs to the heating and cooling system." },
  },
  {
    file: "88 Mill Rd", ends: "2027",
    leave: { answer: "No", page: 9, quote: "Landlord has no right to end this Lease before the Expiration Date." },
    heat: { answer: "Landlord", page: 11, quote: "Landlord shall maintain the building systems at its own cost." },
  },
  {
    file: "Unit 4, Dock Ln", ends: "2031",
    leave: { answer: "After year five", page: 9, quote: "Landlord may end this Lease after the fifth year on 12 months’ notice." },
    heat: { answer: "Shared", page: 13, quote: "The parties shall split the cost of replacing any building system." },
  },
  {
    file: "7 Station Sq", ends: "2028",
    leave: { answer: "If it’s sold", page: 22, quote: "Landlord may end this Lease if the building is sold." },
    heat: { answer: "Landlord", page: 17, quote: "Landlord is responsible for heating, cooling and plumbing." },
  },
];
const ASKS = [
  { key: "leave", text: "Can the landlord end it early?" },
  { key: "heat", text: "Who pays for heating repairs?" },
] as const;

/** Ask one question and every lease answers it. Open an answer for its quote, then mark it verified. */
export function TableDemo() {
  const [ask, setAsk] = useState(0);
  const [open, setOpen] = useState(0);
  const [verified, setVerified] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState(false);
  const { box, step, done, restart } = useSteps(LEASES.length);
  const { key, text } = ASKS[ask];
  const lease = LEASES[open];
  const id = `${key}-${open}`;
  const add = (i: number) => {
    setAsk(i);
    setOpen(0);
    restart();
  };
  return (
    <div className="w-win t-demo" ref={box} role="group" aria-label="Example review table with made-up leases">
      <div className="t-asks">
        {ASKS.map((a, i) => (
          <button key={a.key} type="button" aria-pressed={i === ask} onClick={() => add(i)}><Plus size={15} aria-hidden />{a.text}</button>
        ))}
        <button type="button" className="t-export" aria-pressed={saved} onClick={() => setSaved(true)}>{saved ? <Check size={16} aria-hidden /> : <Download size={16} aria-hidden />} {saved ? "Saved to Excel" : "Excel"}</button>
      </div>
      <div className="t-split">
        <table>
          <thead><tr><th>Lease</th><th>Ends</th><th>{text}</th></tr></thead>
          <tbody>
            {LEASES.map((l, i) => (
              <tr key={l.file} data-on={(done && i === open) || undefined}>
                <td><FileText size={16} aria-hidden /> {l.file}</td>
                <td>{l.ends}</td>
                <td>
                  {i < step ? <button key={key} type="button" aria-pressed={done && i === open} onClick={() => setOpen(i)}>{l[key].answer}{verified[`${key}-${i}`] && <Check size={17} aria-label="Verified" />}</button> : <span className="t-wait">Reading...</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="t-open" data-on={done || undefined} inert={!done}>
          <Source file={lease.file} page={lease[key].page} quote={lease[key].quote} />
          <button type="button" aria-pressed={Boolean(verified[id])} onClick={() => setVerified({ ...verified, [id]: !verified[id] })}><Check size={16} aria-hidden /> {verified[id] ? "Verified" : "Mark verified"}</button>
        </div>
      </div>
    </div>
  );
}
