"use client";

import { useState } from "react";
import { slugOf } from "@/lib/guide-text";
import { matchTools, type MatchQuestion } from "@/lib/quick-match";

/** An answer in the middle of a sentence. The two product names keep their capitals. */
const inline = (label: string) => (/^(?:Microsoft|Google) /.test(label) ? label : label[0].toLowerCase() + label.slice(1));

/** Four short questions that end with the tools that fit the answers. */
export function QuickMatch({ questions }: { questions: MatchQuestion[] }) {
  const [picked, setPicked] = useState<Record<number, number>>({});
  const answered = Object.keys(picked).length;
  const done = answered === questions.length;
  return (
    <div className="b-match">
      <h3>Find the tools that fit your firm</h3>
      {questions.map((q, i) => (
        <div key={q.ask} role="group" aria-label={q.ask}>
          <p>{i + 1}. {q.ask}</p>
          <div>{q.answers.map((a, k) => <button key={a.label} type="button" aria-pressed={picked[i] === k} onClick={() => setPicked({ ...picked, [i]: k })}>{a.label}</button>)}</div>
        </div>
      ))}
      <div className="b-fits" aria-live="polite">
        {done ? (
          <>
            <p>Tools that fit best</p>
            <ol>
              {matchTools(questions, questions.map((_, i) => picked[i])).map(({ tool, fits }) => (
                <li key={tool}><a href={`#${slugOf(tool)}`}>{tool}</a><span>Fits {fits.length} of {questions.length}: {fits.map(inline).join(", ")}</span></li>
              ))}
            </ol>
          </>
        ) : <p>{answered} of {questions.length} answered. Your matches appear here.</p>}
      </div>
    </div>
  );
}
