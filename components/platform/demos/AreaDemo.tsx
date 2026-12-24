"use client";

import { useState } from "react";
import { WorkflowDemo, type Job } from "@/components/home/demos/WorkflowDemo";

/** Pick a practice area or a kind of document, then run a workflow on a made-up file. */
export function AreaDemo({ jobs, label = "Practice area" }: { jobs: { area: string; job?: Job }[]; label?: string }) {
  const [at, setAt] = useState(0);
  return (
    <div className="q-areas">
      <div className="q-pick" role="group" aria-label={label}>
        {jobs.map((j, i) => <button key={j.area} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{j.area}</button>)}
      </div>
      <WorkflowDemo key={at} job={jobs[at].job} />
    </div>
  );
}
