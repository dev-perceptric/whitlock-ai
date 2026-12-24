"use client";

import { Archive, ArrowUp, CalendarDays, FileText, FolderOpen, MessageSquare, Plus, Table2, Workflow, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { SAMPLE_COLUMNS, SAMPLE_FILES } from "@/lib/sample-data";

// The app as people find it on day one: these are the contracts and answers in the sample Vault of every new account.

const FILES = ["Software services agreement", "Office lease", "Supply agreement"];
const SIDE: { icon: LucideIcon; name: string }[] = [
  { icon: Plus, name: "New thread" },
  { icon: FolderOpen, name: "Matters" },
  { icon: Workflow, name: "Workflows" },
  { icon: Archive, name: "Vaults" },
  { icon: Table2, name: "Review tables" },
  { icon: CalendarDays, name: "Key dates" },
];
const QUESTIONS = [
  { column: "Termination for convenience", ask: "Which contracts can our client end early?", lead: "Two of the three contracts let your client end them early:" },
  { column: "Liability cap", ask: "Is liability capped, and at how much?", lead: "Liability is limited in all three contracts:" },
  { column: "Governing law", ask: "Which state’s law applies to each one?", lead: "Each contract follows a different state’s law:" },
].map((q) => ({ ...q, answers: SAMPLE_COLUMNS.find((c) => c.label === q.column)?.answers ?? [] }));

/** The paragraphs of a sample contract, without its title and the line that names the parties. */
const clauses = (file: number) => SAMPLE_FILES[file].text.split("\n\n").slice(2);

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
  const { ask, lead, answers } = QUESTIONS[q];
  const pick = (i: number) => {
    setQ(i);
    setFile(0);
  };
  return (
    <div className="a-app" role="group" aria-label="Try Whitlock with three sample contracts">
      <div className="a-side" aria-hidden="true">
        <b>Whitlock</b>
        {SIDE.map(({ icon: Icon, name }) => (
          <span key={name}><Icon size={15} /> {name}</span>
        ))}
        <small>Recent</small>
        <span data-on><MessageSquare size={15} /> Sample contracts</span>
      </div>
      <div className="a-thread">
        <div className="a-bar"><b>Sample contracts</b><span>3 files</span></div>
        <div className="a-talk" key={q} aria-live="polite">
          <p className="a-ask">{ask}</p>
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
          </div>
        </div>
        <div className="a-next">
          <span>Try another question</span>
          {QUESTIONS.map((x, i) => i !== q && (
            <button key={x.ask} type="button" onClick={() => pick(i)}>{x.ask}<ArrowUp size={15} aria-hidden /></button>
          ))}
        </div>
      </div>
      <div className="a-doc">
        <div className="a-bar"><FileText size={15} aria-hidden /><b>{FILES[file]}</b><span>page 1</span></div>
        <div className="a-page" key={`${q}-${file}`}>
          {clauses(file).map((c) => <Clause key={c} text={c} quote={answers[file]?.quote ?? ""} />)}
        </div>
      </div>
    </div>
  );
}
