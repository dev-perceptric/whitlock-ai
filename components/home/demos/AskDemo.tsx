"use client";

import { ArrowUp, FileText } from "lucide-react";
import { useState } from "react";
import { SAMPLE_COLUMNS, SAMPLE_FILES } from "@/lib/sample-data";
import { Typed } from "./Typed";

// These are the contracts and answers in the sample Vault of every new account.

const FILES = ["Software services agreement", "Office lease", "Supply agreement"];
const QUESTIONS = [
  { column: "Termination for convenience", ask: "Which contracts can our client end early?" },
  { column: "Term", ask: "How long does each contract run?" },
  { column: "Governing law", ask: "Which state’s law applies to each one?" },
].map((q) => ({ ...q, answers: SAMPLE_COLUMNS.find((c) => c.label === q.column)?.answers ?? [] }));

/** The clause an answer came from, with its neighbours, so there's little to read around the quote. */
function clausesNear(file: number, quote: string): string[] {
  const clauses = SAMPLE_FILES[file].text.split("\n\n").slice(2);
  const at = Math.max(0, clauses.findIndex((c) => c.includes(quote)));
  const from = Math.min(Math.max(0, at - 1), Math.max(0, clauses.length - 3));
  return clauses.slice(from, from + 3);
}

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

/** Ask three contracts a question, then open the words behind an answer. */
export function AskDemo() {
  const [q, setQ] = useState(0);
  const [file, setFile] = useState(0);
  // The first question is there when the page opens. Later ones type themselves out.
  const [fresh, setFresh] = useState(false);
  const { ask, answers } = QUESTIONS[q];
  const quote = answers[file]?.quote ?? "";
  const pick = (i: number) => {
    setFresh(true);
    setQ(i);
    setFile(0);
  };
  return (
    <div className="a-app" role="group" aria-label="Try Whitlock with three sample contracts">
      <div className="a-thread">
        <div className="a-talk" key={q} data-fresh={fresh || undefined} aria-live="polite">
          <p className="a-ask">{fresh ? <Typed text={ask} /> : ask}</p>
          {fresh && <p className="a-reading" aria-hidden="true">Reading 3 contracts...</p>}
          <ul className="a-answer">
            {answers.map((a, i) => (
              <li key={FILES[i]}>
                <button type="button" aria-pressed={i === file} onClick={() => setFile(i)}>
                  <span><b>{FILES[i]}</b> {a.answer}</span>
                  <i aria-label={`Source ${i + 1}`}>{i + 1}</i>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="a-next">
          {QUESTIONS.map((x, i) => i !== q && (
            <button key={x.ask} type="button" onClick={() => pick(i)}>{x.ask}<ArrowUp size={16} aria-hidden /></button>
          ))}
        </div>
      </div>
      <div className="a-doc">
        <div className="a-bar"><FileText size={16} aria-hidden /><b>{FILES[file]}</b></div>
        <div className="a-page" key={`${q}-${file}`}>
          {clausesNear(file, quote).map((c) => <Clause key={c} text={c} quote={quote} />)}
        </div>
      </div>
    </div>
  );
}
