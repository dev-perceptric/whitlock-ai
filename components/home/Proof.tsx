"use client";

import { Check, FileText, Flag, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { SAMPLE_COLUMNS, SAMPLE_QUESTION } from "@/lib/sample-data";
import { useSeen } from "./useSeen";

// Every new firm starts with these three contracts, so what people see here is what they find when they sign up.
const quoted = (label: string, file: number) => SAMPLE_COLUMNS.find((c) => c.label === label)?.answers[file].quote ?? "";
const EXIT = "Termination for convenience";

type Source = { file: string; answer: string; before: string; quote: string; after: string };

const SOURCES: Source[] = [
  {
    file: "Software services agreement",
    answer: "Yes. Harbor Freight can end it on 60 days’ written notice.",
    before: "2. Fees. Customer will pay the fees in each Order Form within thirty (30) days of invoice.",
    quote: quoted(EXIT, 0),
    after: "4. Limitation of liability. Each party's total liability under this Agreement is capped at the fees paid by Customer in the twelve (12) months before the claim.",
  },
  {
    file: "Office lease",
    answer: "No. The tenant has no right to end it early.",
    before: "2. Rent. Tenant will pay base rent of $48,000 per month, rising by three percent (3%) each year.",
    quote: quoted(EXIT, 1),
    after: "Landlord may terminate only after an Event of Default that Tenant does not cure within thirty (30) days.",
  },
  {
    file: "Supply agreement",
    answer: "Yes. Either side can end it on 120 days’ written notice.",
    before: "2. Orders. Buyer will place purchase orders at least fourteen (14) days before the delivery date.",
    quote: quoted(EXIT, 2),
    after: "4. Limitation of liability. Supplier's total liability is capped at two million dollars ($2,000,000).",
  },
];

/** The curve from the chosen answer to the line its quote starts on. It is measured, so it still lands when the text wraps differently, and it stops at the margin so it never crosses the words. */
function useThread(on: number) {
  const box = useRef<HTMLDivElement>(null);
  const [path, setPath] = useState("");
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const draw = () => {
      const from = el.querySelector(`[data-from="${on}"]`)?.getBoundingClientRect();
      const mark = el.querySelector(`[data-to="${on}"]`);
      const to = mark?.getClientRects()[0];
      const edge = mark?.parentElement?.getBoundingClientRect().left;
      const at = el.getBoundingClientRect();
      if (!from || !to || edge === undefined) return;
      const [x1, y1, x2, y2] = [from.right - at.left, from.top + from.height / 2 - at.top, edge - at.left - 10, to.top + to.height / 2 - at.top];
      const mid = (x1 + x2) / 2;
      setPath(`M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    void document.fonts?.ready.then(draw);
    return () => ro.disconnect();
  }, [on]);
  return { box, path };
}

/** How to check Whitlock's work: open the source, look for the flag, and look up the cases. */
export function Proof() {
  const [on, setOn] = useState(0);
  const { box, path } = useThread(on);
  const seen = useSeen(box, 0.35);
  return (
    <section className="h-wrap h-proof" id="check">
      <h2>You can check its work</h2>
      <p className="h-sub">AI can get things wrong, so Whitlock makes its answers easy to check. Pick an answer below to see the words it came from.</p>

      <div className="h-open" ref={box} data-seen={seen || undefined}>
        <div className="h-answers">
          <p className="h-asked">{SAMPLE_QUESTION}</p>
          {SOURCES.map((s, i) => (
            <button key={s.file} type="button" aria-pressed={i === on} aria-controls="proof-page" onClick={() => setOn(i)} data-from={i}>
              <span><b>{s.file}</b>{s.answer}</span>
              <span className="d-cite">{i + 1}</span>
            </button>
          ))}
        </div>
        <div className="h-pages" id="proof-page" aria-live="polite">
          {SOURCES.map((s, i) => (
            <div key={s.file} className="h-page" data-on={i === on || undefined} aria-hidden={i !== on}>
              <span className="d-file"><FileText size={14} aria-hidden /> {s.file}, page 1</span>
              <p>{s.before}</p>
              <p>3. {i === 1 ? "Early termination" : "Termination for convenience"}. <mark data-to={i}>{s.quote}</mark></p>
              <p>{s.after}</p>
            </div>
          ))}
        </div>
        {path && (
          <svg className="h-thread" aria-hidden="true">
            <path key={on} d={path} pathLength={1} />
          </svg>
        )}
      </div>

      <div className="h-also">
        <div>
          <h3>It flags what it can&rsquo;t match</h3>
          <p>When a date, an amount or a quote doesn&rsquo;t match the page, the fact is marked, so you know where to look first.</p>
          <div className="h-slip" role="img" aria-label="Example: an invoice total marked Check this, because the amount isn’t on the page.">
            <span className="h-flag"><Flag size={14} /> Check this</span>
            <b>Invoice total: $14,200</b>
            <small>Harbor invoice.pdf, page 3. This amount isn&rsquo;t on the page.</small>
          </div>
        </div>
        <div>
          <h3>It looks up the cases you cite</h3>
          <p>Run a citation check on a brief or a draft. Whitlock looks for each case, and tells you when one can&rsquo;t be found or the name is wrong.</p>
          <ul className="h-slip" aria-label="Example with made-up cases">
            <li><Check size={16} aria-hidden /> <span>Adler v. Finch Supply</span> <b>Found</b></li>
            <li data-bad><X size={16} aria-hidden /> <span>Marlow v. Tate Holdings</span> <b>Not found</b></li>
          </ul>
        </div>
      </div>
      <p className="h-note">The files, names and cases in these examples are made up.</p>
    </section>
  );
}
