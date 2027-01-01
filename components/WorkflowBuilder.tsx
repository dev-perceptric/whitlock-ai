"use client";

import { useState } from "react";
import { Wand2 } from "lucide-react";
import { api } from "@/lib/client";
import type { InputType, PracticeArea } from "@/lib/templates";
import { confirmBox } from "./Confirm";
import { WorkflowEditor } from "./WorkflowEditor";
import type { Sample } from "./TestRun";

type Built = {
  workflow: { name: string; description: string; practiceArea: PracticeArea; inputs: { label: string; type: InputType }[]; steps: { title: string; prompt: string }[] };
  source: "claude" | "starter";
  starter?: string;
};

/** "Describe it and Whitlock builds it": the result opens in the editor to change before saving. */
export function WorkflowBuilder({ samples, demo }: { samples: Sample[]; demo: boolean }) {
  const [description, setDescription] = useState("");
  const [built, setBuilt] = useState<Built | null>(null);
  const [version, setVersion] = useState(0);
  const [edited, setEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const build = async (e: React.FormEvent) => {
    e.preventDefault();
    if (edited && !(await confirmBox("Build it again? The changes you made to the steps below will be replaced.", "Build again"))) return;
    setBusy(true);
    setError("");
    try {
      setBuilt(await api<Built>("/api/workflows/build", { body: { description } }));
      setVersion((v) => v + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const note = built?.source === "starter" && built.starter ? `Demo mode: started from the "${built.starter}" starter workflow, the closest match.` : "";

  return (
    <div className="stack">
      <form className="card builder" onSubmit={build} data-testid="builder">
        <h2>
          <Wand2 size={16} /> Describe the task
        </h2>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. Check every lease for renewal dates and notice periods, then write a short summary for the client."
          aria-label="Describe the workflow"
          maxLength={2000}
          required
        />
        <div className="row">
          {demo && <span className="muted small">Without an API key, Whitlock picks the closest starter workflow.</span>}
          <span className="spacer" />
          <button className="btn" type="submit" disabled={busy || !description.trim()}>
            <Wand2 size={15} /> {busy ? "Building..." : "Build workflow"}
          </button>
        </div>
        {error && <div className="alert error">{error}</div>}
        {built && (
          <div className="alert small" data-testid="built-note">
            {note || "Built from your description. Check the steps below, test it, then save."}
          </div>
        )}
      </form>
      <WorkflowEditor key={version} initial={built?.workflow} samples={samples} onEdited={setEdited} />
    </div>
  );
}
