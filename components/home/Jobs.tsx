"use client";

import Link from "next/link";
import { useState } from "react";
import { Drawing } from "@/components/Drawing";
import { AREA_ITEMS, areaPath } from "@/lib/practice-areas";
import { TEMPLATES, type PracticeArea } from "@/lib/templates";
import { figureFor } from "@/lib/workflow-figures";

/** The groups of workflows, in the order the homepage shows them. General has no page of its own, so its line is here. */
const TEAMS: { area: PracticeArea; line: string }[] = (["Corporate", "Real estate", "Litigation", "Employment", "Personal injury", "General"] as const).map((area) => ({
  area,
  line: AREA_ITEMS.find((a) => a.area === area)?.line ?? "Write the client a clear update from a file and your notes.",
}));

/** The built-in workflows, by the kind of firm they help. */
export function Jobs() {
  const [area, setArea] = useState<PracticeArea>(TEAMS[0].area);
  const page = AREA_ITEMS.find((a) => a.area === area);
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
      <div>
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
        {page && <p className="h-jobs-more"><Link href={areaPath(page.slug)}>See Whitlock for {page.area.toLowerCase()} work</Link></p>}
      </div>
    </div>
  );
}
