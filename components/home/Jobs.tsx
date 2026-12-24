"use client";

import { useState } from "react";
import { Drawing } from "@/components/Drawing";
import { TEMPLATES, type PracticeArea } from "@/lib/templates";
import { figureFor } from "@/lib/workflow-figures";

/** Who each group of workflows is for, in the order the homepage shows them. */
const TEAMS: { area: PracticeArea; line: string }[] = [
  { area: "Corporate", line: "Review NDAs and purchase agreements, and compare drafts clause by clause." },
  { area: "Real estate", line: "Pull key terms and renewal dates out of your leases." },
  { area: "Litigation", line: "Summarize depositions, build a chronology and draft discovery responses." },
  { area: "Employment", line: "Check agreements, severance offers and handbook policies." },
  { area: "Personal injury", line: "Turn records and bills into a timeline and a demand letter. Please use made-up records for now." },
  { area: "General", line: "Write the client a clear update from a file and your notes." },
];

/** The built-in workflows, by the kind of firm they help. */
export function Jobs() {
  const [area, setArea] = useState<PracticeArea>(TEAMS[0].area);
  return (
    <div className="h-teams">
      <div className="h-areas" role="group" aria-label="Kind of work">
        {TEAMS.map((t) => (
          <button key={t.area} type="button" aria-pressed={t.area === area} onClick={() => setArea(t.area)}>
            <b>{t.area}</b>
            <span>{t.line}</span>
          </button>
        ))}
      </div>
      <ul className="h-jobs">
        {TEMPLATES.filter((t) => t.practiceArea === area).map((t) => (
          <li key={t.name}>
            <Drawing figure={figureFor(t.name)} />
            <div>
              <h3>{t.name}</h3>
              <p>{t.description}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
