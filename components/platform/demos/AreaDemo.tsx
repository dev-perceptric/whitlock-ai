"use client";

import { useState } from "react";
import { WorkflowDemo, type Job } from "@/components/home/demos/WorkflowDemo";

/** Pick a practice area, then run one of its workflows on a made-up file. */
export function AreaDemo({ jobs }: { jobs: { area: string; job: Job }[] }) {
  const [at, setAt] = useState(0);
  return (
    <div className="q-areas">
      <div className="q-pick" role="group" aria-label="Practice area">
        {jobs.map((j, i) => <button key={j.area} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{j.area}</button>)}
      </div>
      <WorkflowDemo key={at} job={jobs[at].job} />
    </div>
  );
}
