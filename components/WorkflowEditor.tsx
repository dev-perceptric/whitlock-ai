"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { api } from "@/lib/client";
import { checkNames, INPUT_TYPE_LABEL, INPUT_TYPES, PRACTICE_AREAS, type InputType, type PracticeArea, type WorkflowInput } from "@/lib/templates";
import { TestRun, type Sample } from "./TestRun";

const MAX_INPUTS = 5;

/** The prompt name for an input label, matching the server: "Client notes" becomes client_notes. */
function keyFor(label: string): string {
  // Accepts: runs of anything but a-z and 0-9, so "Client notes!" becomes "client_notes_".
  // Rejects: nothing; plain letters and digits are left as they are ("notes2" stays "notes2").
  // https://regex101.com/?regex=%5B%5Ea-z0-9%5D%2B&flags=g&testString=client%20notes!
  const key = label.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  // Accepts: underscores at the start or end, as in "_client_notes_".
  // Rejects: underscores in the middle, as in "client_notes".
  // https://regex101.com/?regex=%5E_%2B%7C_%2B%24&flags=g&testString=_client_notes_
  return key.replace(/^_+|_+$/g, "") || "input";
}

type Step = { title: string; prompt: string };

export function WorkflowEditor({
  id,
  initial,
  samples = [],
}: {
  id?: string;
  initial?: { name: string; description: string; steps: Step[]; practiceArea: PracticeArea; inputs: Pick<WorkflowInput, "label" | "type">[] };
  /** Files the user can pick for a test run. */
  samples?: Sample[];
}) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [steps, setSteps] = useState<Step[]>(
    initial?.steps ?? [{ title: "", prompt: "{{input}}" }],
  );
  const [practiceArea, setPracticeArea] = useState<PracticeArea>(initial?.practiceArea ?? "General");
  const [inputs, setInputs] = useState<{ label: string; type: InputType }[]>(initial?.inputs.map((x) => ({ label: x.label, type: x.type })) ?? []);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draftId, setDraftId] = useState("");
  const [improving, setImproving] = useState<number | null>(null);
  const keys = inputs.map((x) => keyFor(x.label));
  const issues = checkNames(keys, steps);
  const badSteps = new Set(issues.map((x) => x.step));
  const setInput = (i: number, patch: Partial<{ label: string; type: InputType }>) => setInputs((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const update = (i: number, patch: Partial<Step>) =>
    setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) =>
    setSteps((s) => {
      const t = [...s];
      const [x] = t.splice(i, 1);
      t.splice(i + d, 0, x);
      return t;
    });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (issues.length) {
      setError("Fix the names flagged below before saving.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (id) {
        await api(`/api/workflows/${id}`, {
          method: "PUT",
          body: { name, description, steps, practiceArea, inputs, draftId },
        });
        router.push(`/workflows/${id}`);
      } else {
        const r = await api<{ id: string }>("/api/workflows", {
          body: { name, description, steps, practiceArea, inputs, draftId },
        });
        router.push(`/workflows/${r.id}`);
      }
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="stack">
      {error && <div className="alert error">{error}</div>}
      <div className="card">
        <div className="field">
          <label htmlFor="wf-name">Name</label>
          <input
            id="wf-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={120}
          />
        </div>
        <div className="field">
          <label htmlFor="wf-area">Practice area</label>
          <select id="wf-area" value={practiceArea} onChange={(e) => setPracticeArea(e.target.value as PracticeArea)}>
            {PRACTICE_AREAS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="wf-desc">Description</label>
          <input
            id="wf-desc"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={500}
          />
        </div>
      </div>
      <div className="card">
        <h2>Inputs</h2>
        <p className="small muted">
          What the person running this workflow gives it. Use each input in a prompt by its name, such as <code>{"{{client_notes}}"}</code>.
          {inputs.length === 0 && (
            <>
              {" "}
              With no inputs, a run asks for one file or pasted text, called <code>{"{{input}}"}</code>.
            </>
          )}
        </p>
        {inputs.map((x, i) => (
          <div className="wf-input-row" key={i}>
            <input
              type="text"
              value={x.label}
              onChange={(e) => setInput(i, { label: e.target.value })}
              placeholder="e.g. Client notes"
              aria-label={`Input ${i + 1} name`}
              required
              maxLength={80}
            />
            <select value={x.type} onChange={(e) => setInput(i, { type: e.target.value as InputType })} aria-label={`Input ${i + 1} type`}>
              {INPUT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {INPUT_TYPE_LABEL[t]}
                </option>
              ))}
            </select>
            <code className="wf-input-key">{`{{${keyFor(x.label)}}}`}</code>
            <button type="button" className="btn ghost sm" onClick={() => setInputs((xs) => xs.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
        ))}
        <button type="button" className="btn secondary sm" disabled={inputs.length >= MAX_INPUTS} onClick={() => setInputs((xs) => [...xs, { label: "", type: "file" }])}>
          + Add input
        </button>
      </div>
      <div className="alert info">
        In a prompt, <code>{"{{previous}}"}</code> is the output of the step before. Steps run in order.
      </div>
      <div className="canvas" style={{ alignItems: "stretch" }}>
        {steps.map((s, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
            }}
          >
            {i > 0 && <div className="connector" />}
            <div className={`node wf-step ${badSteps.has(i) ? "has-issue" : ""}`}>
              <div
                className="row"
                style={{ marginBottom: 10, flexWrap: "nowrap" }}
              >
                <span
                  className={`node-ic ${["purple", "orange", "green", "blue"][i % 4]}`}
                >
                  {i + 1}
                </span>
                <input
                  type="text"
                  value={s.title}
                  onChange={(e) => update(i, { title: e.target.value })}
                  placeholder="Step title"
                  aria-label={`Step ${i + 1} title`}
                  required
                  maxLength={120}
                  style={{ flex: 1, width: "auto" }}
                />
                <button
                  type="button"
                  className="btn ghost sm"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                  aria-label="Move up"
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="btn ghost sm"
                  disabled={i === steps.length - 1}
                  onClick={() => move(i, 1)}
                  aria-label="Move down"
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={() => setImproving(improving === i ? null : i)}
                  aria-label={`Improve step ${i + 1}`}
                  title="Rewrite this prompt with AI"
                >
                  <Sparkles size={14} /> Improve
                </button>
                <button
                  type="button"
                  className="btn ghost sm"
                  disabled={steps.length === 1}
                  onClick={() => setSteps((x) => x.filter((_, j) => j !== i))}
                >
                  Remove
                </button>
              </div>
              <textarea
                value={s.prompt}
                onChange={(e) => update(i, { prompt: e.target.value })}
                aria-label={`Step ${i + 1} prompt`}
                required
                maxLength={20000}
                className="wf-prompt"
              />
              {improving === i && (
                <ImproveStep
                  step={s}
                  names={keys}
                  first={i === 0}
                  onDone={(prompt) => {
                    update(i, { prompt });
                    setImproving(null);
                  }}
                />
              )}
            </div>
          </div>
        ))}
      </div>
      {issues.length > 0 && (
        <div className="alert error" data-testid="name-issues">
          {issues.map((x) => (
            <div key={`${x.step}-${x.name}`}>{x.message}</div>
          ))}
        </div>
      )}
      <TestRun
        samples={samples}
        workflow={{ name, description, steps, practiceArea, inputs }}
        blocked={issues.length > 0}
        draftId={draftId}
        onDraft={setDraftId}
      />
      <div className="row">
        <button
          type="button"
          className="btn secondary"
          disabled={steps.length >= 10}
          onClick={() =>
            setSteps((s) => [...s, { title: "", prompt: "{{previous}}" }])
          }
        >
          + Add step
        </button>
        <span className="spacer" />
        <button className="btn" type="submit" disabled={busy || issues.length > 0}>
          {busy ? "Saving..." : "Save workflow"}
        </button>
      </div>
    </form>
  );
}

/** "Improve this step": the user says what to change and AI rewrites the prompt. */
function ImproveStep({ step, names, first, onDone }: { step: Step; names: string[]; first: boolean; onDone: (prompt: string) => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ prompt: string }>("/api/workflows/improve-step", { body: { title: step.title, prompt: step.prompt, note, names, first } });
      onDone(r.prompt);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="wf-improve" data-testid="improve-step">
      {error && <div className="alert error">{error}</div>}
      <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should change? e.g. Put the dates in a table" aria-label="What to change" maxLength={2000} />
      <button type="button" className="btn sm" disabled={busy || !note.trim()} onClick={run}>
        {busy ? "Rewriting..." : "Rewrite prompt"}
      </button>
    </div>
  );
}
