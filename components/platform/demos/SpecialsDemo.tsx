"use client";

import { Receipt } from "lucide-react";
import { useState } from "react";
import { Source, type Quote } from "@/components/home/demos/Source";

type Bill = { provider: string; when: string; cost: number; twin?: boolean; source: Quote };

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;
const BILLS: Bill[] = [
  { provider: "Harbor Emergency", when: "Mar 2", cost: 4180, source: { file: "ER bill", page: 1, before: "Date of service 03/02.", quote: "Emergency visit, total charges $4,180.00" } },
  { provider: "Bayside Orthopedics", when: "Apr 19", cost: 420, source: { file: "Clinic statement", page: 1, before: "Date of service 04/19.", quote: "Office visit $420.00" } },
  { provider: "Bayside Orthopedics", when: "Apr 19", cost: 420, twin: true, source: { file: "Clinic reminder", page: 1, before: "Second notice. 04/19.", quote: "Office visit $420.00" } },
  { provider: "Coast Imaging", when: "Apr 28", cost: 2150, source: { file: "MRI invoice", page: 1, before: "Date of service 04/28.", quote: "MRI, lumbar spine $2,150.00" } },
];

/** Bills added up, with one that looks like a repeat. It counts until someone leaves it out. */
export function SpecialsDemo() {
  const [at, setAt] = useState(0);
  const [choice, setChoice] = useState<"out" | "keep" | null>(null);
  const total = BILLS.reduce((sum, b) => sum + (b.twin && choice === "out" ? 0 : b.cost), 0);
  return (
    <div className="w-win y-demo" role="group" aria-label="Example medical bills for a made-up client">
      <div className="a-bar"><Receipt size={16} aria-hidden /><b>Specials: Reyes</b><span>Amounts billed</span></div>
      <div className="i-split">
        <div>
          <ul className="i-rows">
            {BILLS.map((b, i) => (
              <li key={b.source.file} data-out={(b.twin && choice === "out") || undefined}>
                <button type="button" aria-pressed={i === at} onClick={() => setAt(i)}><span>{b.when}</span><b>{b.provider}</b><span>{usd(b.cost)}</span></button>
                {b.twin && (
                  <div className="y-twin">
                    {choice ? <span>{choice === "out" ? "Left out of the total." : "Both kept."}</span> : <span>Possible duplicate</span>}
                    {choice ? <button type="button" onClick={() => setChoice(null)}>Undo</button> : (
                      <>
                        <button type="button" className="y-out" onClick={() => setChoice("out")}>Leave out</button>
                        <button type="button" onClick={() => setChoice("keep")}>Keep both</button>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="y-total" aria-live="polite"><b>Total billed</b><b>{usd(total)}</b></p>
        </div>
        <div className="i-source" aria-live="polite"><Source {...BILLS[at].source} /></div>
      </div>
    </div>
  );
}
