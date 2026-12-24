"use client";

import { ArrowUp, BookCheck, Check, Download, FileText, MessageSquareQuote, Paperclip, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Typed } from "./Typed";
import { useSteps } from "./useSteps";

const FILE = "Orbit supply agreement";
const ASK = "Check this against our supply playbook and fix what fails.";
const FOLLOW_UP = "What would 12 months of fees come to?";
const WORK = [
  { text: `Read ${FILE}.docx`, detail: "9 pages" },
  { text: "Checked it against Supply playbook", detail: "5 of 8 rules are fine" },
  { text: "Suggested edits", detail: "2 edits" },
];
const RULES = [
  { status: "Fails", clause: "Liability cap", why: "Your playbook asks for at least 12 months of fees.", find: "limited to $50,000", put: "limited to the fees paid in the 12 months before the claim" },
  { status: "Fails", clause: "Renewal", why: "Your playbook allows one year at a time.", find: "three-year terms", put: "one-year terms" },
  { status: "Missing", clause: "Client data", why: "Nothing in the contract says how the supplier protects your client’s data." },
];
const FINE = ["Payment terms", "Termination", "Warranties", "Governing law", "Assignment"];

/** A whole job handed over in one message: the contract goes in, and a Word file with tracked changes comes out. */
export function HandOverDemo() {
  const [attached, setAttached] = useState(false);
  const [sent, setSent] = useState(false);
  const [fix, setFix] = useState([true, true]);
  const [all, setAll] = useState(false);
  const [asked, setAsked] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [out, setOut] = useState(false);
  const { box, step, done: finished, restart } = useSteps(WORK.length + 1, false);
  const done = sent && finished;
  const talk = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const picked = fix.filter(Boolean).length;
  const start = useCallback(restart, []); // eslint-disable-line react-hooks/exhaustive-deps -- restart only sets state
  const answer = useCallback(() => setAnswered(true), []);

  // Keep the newest part of the chat, and the clause it's about, in view.
  useEffect(() => {
    if (asked || answered) talk.current?.scrollTo({ top: talk.current.scrollHeight, behavior: "smooth" });
  }, [asked, answered]);
  useEffect(() => {
    const el = paper.current?.querySelector<HTMLElement>(out ? "ins" : answered ? "[data-fee]" : "[data-spot]");
    if (el && paper.current) paper.current.scrollTo({ top: el.offsetTop - paper.current.clientHeight / 3, behavior: "smooth" });
  }, [out, answered, done]);

  const clause = (i: number) => {
    const { find, put } = RULES[i];
    if (out && fix[i]) return <><del>{find}</del> <ins>{put}</ins></>;
    return done ? <mark data-spot>{find}</mark> : find;
  };

  return (
    <div className="w-win r-demo" ref={box} role="group" aria-label="Example of handing Whitlock a contract to review">
      <div className="r-chat">
        <div className="a-bar"><b>New thread</b><span>{sent && !done ? "Working..." : "Playbook: Supply"}</span></div>
        <div className="r-talk" ref={talk} tabIndex={0} aria-label="The chat">
          {!sent && <p className="r-hello">Attach a contract and tell Whitlock what you need.</p>}
          {sent && (
            <>
              <div className="a-ask"><i className="r-file"><FileText size={14} aria-hidden /> {FILE}.docx</i><Typed text={ASK} onDone={start} /></div>
              <ul className="r-work">
                {WORK.slice(0, step).map((w) => <li key={w.text}><Check size={14} aria-hidden /> {w.text} <small>{w.detail}</small></li>)}
              </ul>
            </>
          )}
          {done && (
            <div className="r-reply">
              <p>Three rules need a look. The biggest is the liability cap, which is <span className="r-pick" data-on={asked || undefined}>limited to $50,000</span>. <button type="button" className="r-about" disabled={asked} onClick={() => setAsked(true)}><MessageSquareQuote size={14} aria-hidden /> Ask about this</button></p>
              <section>
                <div className="r-head"><BookCheck size={16} aria-hidden /> <b>Supply playbook</b></div>
                {RULES.map((r, i) => (
                  <div key={r.clause} className="r-rule">
                    <div>
                      <i data-level={r.status === "Fails" ? "high" : undefined}>{r.status}</i> <b>{r.clause}</b>
                      {r.find && (
                        <span>
                          <button type="button" aria-pressed={fix[i]} onClick={() => setFix(fix.map((x, k) => (k === i ? true : x)))}><Check size={13} aria-hidden /> Fix</button>
                          <button type="button" aria-pressed={!fix[i]} onClick={() => setFix(fix.map((x, k) => (k === i ? false : x)))}><X size={13} aria-hidden /> Leave</button>
                        </span>
                      )}
                    </div>
                    <p>{r.why}</p>
                    {r.find && <p className="r-diff"><del>{r.find}</del> <ins>{r.put}</ins></p>}
                  </div>
                ))}
                {all && <p className="r-fine">{FINE.map((f) => <span key={f}><Check size={13} aria-hidden /> {f}</span>)}</p>}
                <button type="button" className="r-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show only what needs a look" : `Show ${FINE.length} more rules that are fine`}</button>
              </section>
            </div>
          )}
          {asked && (
            <>
              <div className="a-ask"><q>limited to $50,000</q><Typed text={FOLLOW_UP} onDone={answer} /></div>
              {answered && <p className="r-reply">$312,000. Section 3 sets the fee at $26,000 a month <i className="r-cite">1</i>, so the current cap covers less than two months.</p>}
            </>
          )}
        </div>
        {done ? (
          <div className="r-send r-out">
            <small>{picked} of 2 fixes picked</small>
            <button type="button" className="r-go" disabled={!picked || out} onClick={() => setOut(true)}><Download size={15} aria-hidden /> {out ? "Downloaded" : "Download Word"}</button>
          </div>
        ) : (
          <div className="r-send">
            {attached && !sent && <i className="r-file"><FileText size={14} aria-hidden /> {FILE}.docx</i>}
            <p>{attached && !sent ? ASK : "Ask Whitlock anything..."}</p>
            <button type="button" className="r-attach" aria-label="Attach files" disabled={attached} onClick={() => setAttached(true)}><Paperclip size={17} aria-hidden /></button>
            <button type="button" className="r-up" aria-label="Send" disabled={!attached || sent} onClick={() => setSent(true)}><ArrowUp size={17} aria-hidden /></button>
          </div>
        )}
      </div>
      <div className="r-doc">
        <div className="a-bar"><FileText size={15} aria-hidden /><b>{attached ? `${FILE}${out ? " (Whitlock redline)" : ""}.docx` : "No file open"}</b></div>
        <div className="d-desk" ref={paper} tabIndex={0} aria-label="The contract">
          {attached && (
            <div className="d-paper">
              <h4>Supply Agreement</h4>
              <p>This Agreement is between Orbit Components, Inc. (“Supplier”) and Fernhill Devices LLC (“Customer”).</p>
              <p><b>1. Supply.</b> Supplier shall deliver the parts listed in each order.</p>
              <p><b>2. Term.</b> This Agreement starts on the date it is signed and renews for {clause(1)} unless either party gives 90 days’ notice.</p>
              <p><b>3. Fees.</b> Customer shall pay {answered && !out ? <mark data-fee>$26,000 per month</mark> : "$26,000 per month"}, within 30 days of each invoice.</p>
              <p><b>4. Warranty.</b> Supplier warrants that the parts will match the agreed specifications for 12 months.</p>
              <p><b>5. Liability.</b> Supplier’s total liability under this Agreement is {clause(0)}.</p>
              <p><b>6. Governing law.</b> The laws of the State of Delaware govern this Agreement.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
