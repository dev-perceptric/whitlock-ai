"use client";

import { ArrowUp, Check, Download, FileText, Paperclip, X } from "lucide-react";
import { useCallback, useState } from "react";
import { Typed } from "./Typed";
import { useSteps } from "./useSteps";

const FILE = "Orbit supply agreement";
const ASK = "Check this against our playbook.";
const RULES = [
  { clause: "Liability cap", find: "$50,000", put: "12 months of fees" },
  { clause: "Renewal", find: "three-year terms", put: "one-year terms" },
];

/** A whole job handed over in one message: the contract goes in, and a Word file with tracked changes comes out. */
export function HandOverDemo() {
  const [attached, setAttached] = useState(false);
  const [sent, setSent] = useState(false);
  const [fix, setFix] = useState([true, true]);
  const [out, setOut] = useState(false);
  const { box, done: finished, restart } = useSteps(3, false);
  const done = sent && finished;
  const picked = fix.filter(Boolean).length;
  const start = useCallback(restart, []); // eslint-disable-line react-hooks/exhaustive-deps -- restart only sets state

  const clause = (i: number) => {
    const { find, put } = RULES[i];
    if (out && fix[i]) return <><del>{find}</del> <ins>{put}</ins></>;
    return done ? <mark>{find}</mark> : find;
  };

  return (
    <div className="w-win r-demo" ref={box} role="group" aria-label="Example of handing Whitlock a contract to review">
      <div className="r-chat">
        <div className="r-talk">
          {!sent && <p className="r-hello">Attach a contract and describe the review.</p>}
          {sent && <div className="a-ask"><Typed text={ASK} onDone={start} /></div>}
          {sent && !done && <p className="r-wait">Reading 9 pages...</p>}
          {done && (
            <div className="r-reply">
              <p>Two terms depart from your playbook.</p>
              {RULES.map((r, i) => (
                <div key={r.clause} className="r-rule">
                  <b>{r.clause}</b>
                  <span>
                    <button type="button" aria-pressed={fix[i]} onClick={() => setFix(fix.map((x, k) => (k === i ? true : x)))}><Check size={14} aria-hidden /> Fix</button>
                    <button type="button" aria-pressed={!fix[i]} onClick={() => setFix(fix.map((x, k) => (k === i ? false : x)))}><X size={14} aria-hidden /> Leave</button>
                  </span>
                  <p><del>{r.find}</del> <ins>{r.put}</ins></p>
                </div>
              ))}
              <button type="button" className="r-go" disabled={!picked || out} onClick={() => setOut(true)}>{out ? <Check size={17} aria-hidden /> : <Download size={17} aria-hidden />} {out ? "Redline downloaded" : "Download redline"}</button>
            </div>
          )}
        </div>
        {!done && (
          <div className="r-send">
            {attached && !sent && <i className="r-file"><FileText size={15} aria-hidden /> {FILE}</i>}
            <p>{attached && !sent ? ASK : "Ask Whitlock anything..."}</p>
            <button type="button" className="r-attach" aria-label="Attach files" disabled={attached} onClick={() => setAttached(true)}><Paperclip size={18} aria-hidden /></button>
            <button type="button" className="r-up" aria-label="Send" disabled={!attached || sent} onClick={() => setSent(true)}><ArrowUp size={18} aria-hidden /></button>
          </div>
        )}
      </div>
      <div className="r-doc">
        <div className="a-bar"><FileText size={16} aria-hidden /><b>{attached ? FILE : "No file yet"}</b>{out && <span>Tracked changes</span>}</div>
        <div className="a-page">
          {attached && (
            <>
              <p>2. Term. This Agreement renews for {clause(1)} unless either party gives 90 days’ notice.</p>
              <p>3. Fees. Customer shall pay $26,000 per month.</p>
              <p>5. Liability. Supplier’s total liability is limited to {clause(0)}.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
