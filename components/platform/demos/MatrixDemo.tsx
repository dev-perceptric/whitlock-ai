"use client";

import { Check, Flag, Table2 } from "lucide-react";
import { useState } from "react";
import { Source } from "@/components/home/demos/Source";

type Cell = { answer: string; page: number; quote: string };
type Row = { file: string; cells: Cell[] };
type Mark = "Verified" | "Flagged";

const COLUMNS = ["Renews by itself?", "Liability cap", "Notice to end"];
const ROWS: Row[] = [
  {
    file: "Orbit supply",
    cells: [
      { answer: "Yes", page: 2, quote: "This Agreement renews for one-year terms unless either party gives notice." },
      { answer: "$50,000", page: 7, quote: "Supplier’s total liability is limited to $50,000." },
      { answer: "90 days", page: 2, quote: "Either party may end this Agreement on 90 days’ notice." },
    ],
  },
  {
    file: "Pine Rd services",
    cells: [
      { answer: "No", page: 1, quote: "This Agreement ends on the Expiration Date and does not renew." },
      { answer: "12 months of fees", page: 5, quote: "Liability is capped at the fees paid in the prior 12 months." },
      { answer: "30 days", page: 4, quote: "Customer may end this Agreement on 30 days’ notice." },
    ],
  },
  {
    file: "Calder software",
    cells: [
      { answer: "Yes", page: 3, quote: "The Term renews each year for a further 12 months." },
      { answer: "No cap", page: 9, quote: "Nothing in this Agreement limits Vendor’s liability to Customer." },
      { answer: "60 days", page: 3, quote: "Customer shall give 60 days’ notice before a renewal date." },
    ],
  },
];

/** A review table: open the words behind a cell, then mark the row. */
export function MatrixDemo() {
  const [at, setAt] = useState<[number, number]>([0, 0]);
  const [marks, setMarks] = useState<(Mark | undefined)[]>([]);
  const [row, column] = at;
  const cell = ROWS[row].cells[column];
  const mark = (m: Mark) => setMarks(ROWS.map((_, i) => (i === row ? (marks[i] === m ? undefined : m) : marks[i])));
  return (
    <div className="w-win x-demo" role="group" aria-label="Example review table with three made-up contracts">
      <div className="a-bar"><Table2 size={16} aria-hidden /><b>Vendor contracts</b><span>{ROWS.length} files</span></div>
      <div className="x-split">
        <div className="x-scroll">
          <table>
            <thead><tr><th scope="col">Contract</th>{COLUMNS.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>
              {ROWS.map((r, i) => (
                <tr key={r.file}>
                  <th scope="row">{r.file}{marks[i] && <span data-mark={marks[i]}>{marks[i]}</span>}</th>
                  {r.cells.map((c, k) => (
                    <td key={COLUMNS[k]}><button type="button" aria-pressed={i === row && k === column} onClick={() => setAt([i, k])}>{c.answer}</button></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="x-source" aria-live="polite">
          <Source file={ROWS[row].file} page={cell.page} quote={cell.quote} />
          <div className="x-do">
            <button type="button" className="x-ok" aria-pressed={marks[row] === "Verified"} onClick={() => mark("Verified")}><Check size={16} aria-hidden /> Mark row verified</button>
            <button type="button" className="x-flag" aria-pressed={marks[row] === "Flagged"} onClick={() => mark("Flagged")}><Flag size={16} aria-hidden /> Flag it</button>
          </div>
        </div>
      </div>
    </div>
  );
}
