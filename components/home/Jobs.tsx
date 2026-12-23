"use client";

import { useState } from "react";
import { Drawing } from "@/components/Drawing";
import { PRACTICE_AREAS, TEMPLATES } from "@/lib/templates";
import { figureFor } from "@/lib/workflow-figures";

const ALL = "All";
const FIRST = 8;
const AREAS = [ALL, ...PRACTICE_AREAS.filter((a) => TEMPLATES.some((t) => t.practiceArea === a))];

/** The built-in workflows, four to a row, each with its own drawing. */
export function Jobs() {
  const [area, setArea] = useState(ALL);
  const [more, setMore] = useState(false);
  const match = TEMPLATES.filter((t) => area === ALL || t.practiceArea === area);
  const shown = more || area !== ALL ? match : match.slice(0, FIRST);
  return (
    <>
      <div className="h-areas" role="group" aria-label="Practice area">
        {AREAS.map((a) => (
          <button key={a} type="button" aria-pressed={a === area} onClick={() => setArea(a)}>{a}</button>
        ))}
      </div>
      <ul className="h-jobs">
        {shown.map((t) => (
          <li key={t.name}>
            <Drawing figure={figureFor(t.name)} />
            <h3>{t.name}</h3>
            <p>{t.description}</p>
          </li>
        ))}
      </ul>
      {shown.length < match.length && (
        <button type="button" className="h-btn plain" onClick={() => setMore(true)}>Show all {match.length}</button>
      )}
    </>
  );
}
