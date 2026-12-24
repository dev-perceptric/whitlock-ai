"use client";

import { Archive, ArrowUp, CalendarDays, FileText, FolderOpen, Plus, Table2, Workflow, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { SAMPLE_COLUMNS, SAMPLE_FILES } from "@/lib/sample-data";
import { Photo } from "../Photo";
import maya from "../photos/face-maya.webp";
import { Typed } from "./Typed";

// The app as people find it on day one: these are the contracts and answers in the sample Vault of every new account.

const FILES = ["Software services agreement", "Office lease", "Supply agreement"];
const SIDE: { icon: LucideIcon; name: string; on?: boolean }[] = [
  { icon: Plus, name: "New thread" },
  { icon: FolderOpen, name: "Matters" },
  { icon: Workflow, name: "Workflows" },
  { icon: Archive, name: "Vaults", on: true },
  { icon: Table2, name: "Review tables" },
  { icon: CalendarDays, name: "Key dates" },
];
const QUESTIONS = [
  {
    column: "Termination for convenience",
    ask: "Which contracts can our client end early?",
    lead: "Two of the three contracts let your client end them early:",
    note: "If the goal is to cut costs soon, the software agreement is the fastest to end.",
  },
  {
    column: "Term",
    ask: "How long does each contract run?",
    lead: "The terms run from two to ten years:",
    note: "Only the software agreement renews on its own, so its notice date is the one to watch.",
  },
  {
    column: "Liability cap",
    ask: "Is liability capped, and at how much?",
    lead: "Liability is limited in all three contracts:",
    note: "The supply agreement is the only one with a fixed dollar amount.",
  },
  {
    column: "Governing law",
    ask: "Which state’s law applies to each one?",
    lead: "Each contract follows a different state’s law:",
    note: "A dispute that touches all three could bring in three sets of rules.",
  },
].map((q) => ({ ...q, answers: SAMPLE_COLUMNS.find((c) => c.label === q.column)?.answers ?? [] }));

/** The title, the parties and the clauses of a sample contract. */
const paragraphs = (file: number) => SAMPLE_FILES[file].text.split("\n\n");

function Clause({ text, quote }: { text: string; quote: string }) {
  const at = text.indexOf(quote);
  if (at < 0) return <p>{text}</p>;
  return (
    <p data-hit>
      {text.slice(0, at)}
      <mark>{quote}</mark>
      {text.slice(at + quote.length)}
    </p>
  );
}

/** A working copy of the app: pick a question, then a source number, and the contract opens at the quote. */
export function AskDemo() {
  const [q, setQ] = useState(0);
  const [file, setFile] = useState(0);
  // The first question is there when the page opens. Later ones type themselves out.
  const [fresh, setFresh] = useState(false);
  const { ask, lead, note, answers } = QUESTIONS[q];
  const [title, ...rest] = paragraphs(file);
  const pick = (i: number) => {
    setFresh(true);
    setQ(i);
    setFile(0);
  };
  return (
    <div className="a-app" role="group" aria-label="Try Whitlock with three sample contracts">
      <div className="a-side">
        <b>Whitlock</b>
        <div aria-hidden="true">
          {SIDE.map(({ icon: Icon, name, on }) => (
            <span key={name} data-on={on || undefined}><Icon size={15} /> {name}</span>
          ))}
        </div>
        <small>Files in this Vault</small>
        {FILES.map((f, i) => (
          <button key={f} type="button" aria-pressed={i === file} onClick={() => setFile(i)}><FileText size={15} aria-hidden /> <span>{f}</span></button>
        ))}
        <div className="a-me" aria-hidden="true"><Photo src={maya} alt="" /><span>Maya Torres<small>Associate</small></span></div>
      </div>
      <div className="a-thread">
        <div className="a-bar"><b>Sample contracts</b><span>3 files read</span></div>
        <div className="a-talk" key={q} data-fresh={fresh || undefined} aria-live="polite">
          <p className="a-ask">{fresh ? <Typed text={ask} /> : ask}</p>
          {fresh && <p className="a-reading" aria-hidden="true">Reading 3 files...</p>}
          <div className="a-answer">
            <p>{lead}</p>
            <ul>
              {answers.map((a, i) => (
                <li key={FILES[i]}>
                  <button type="button" aria-pressed={i === file} onClick={() => setFile(i)}>
                    <span><b>{FILES[i]}:</b> {a.answer}</span>
                    <i aria-label={`Source ${i + 1}`}>{i + 1}</i>
                  </button>
                </li>
              ))}
            </ul>
            <p>{note}</p>
          </div>
        </div>
        <div className="a-next">
          <span>Ask something else</span>
          {QUESTIONS.map((x, i) => i !== q && (
            <button key={x.ask} type="button" onClick={() => pick(i)}>{x.ask}<ArrowUp size={15} aria-hidden /></button>
          ))}
        </div>
      </div>
      <div className="a-doc">
        <div className="a-bar"><FileText size={15} aria-hidden /><b>{FILES[file]}</b><span>page 1</span></div>
        <div className="a-page" key={`${q}-${file}`}>
          <b>{title}</b>
          {rest.map((c) => <Clause key={c} text={c} quote={answers[file]?.quote ?? ""} />)}
        </div>
      </div>
    </div>
  );
}
