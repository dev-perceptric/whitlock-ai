"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Layers, LogIn, Plus, Save, Sparkles, X } from "lucide-react";
import { api } from "@/lib/client";
import { checkNames, inputName, INPUT_TYPE_LABEL, INPUT_TYPES, PRACTICE_AREAS, type InputType, type PracticeArea } from "@/lib/templates";
import { TestRun, type Sample } from "./TestRun";
import { Select } from "./Select";

const MAX_INPUTS = 5;

type EditInput = { key?: string; label: string; type: InputType };
type Step = { title: string; prompt: string };

export function WorkflowEditor({
  id,
  initial,
  samples = [],
  onEdited,
}: {
  id?: string;
  initial?: { name: string; description: string; steps: Step[]; practiceArea: PracticeArea; inputs: EditInput[] };
  /** Files the user can pick for a test run. */
  samples?: Sample[];
  /** Told whether the form now differs from what it opened with. */
  onEdited?: (edited: boolean) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [steps, setSteps] = useState<Step[]>(
    initial?.steps ?? [{ title: "", prompt: "{{input}}" }],
  );
  const [practiceArea, setPracticeArea] = useState<PracticeArea>(initial?.practiceArea ?? "General");
  const [inputs, setInputs] = useState<EditInput[]>(initial?.inputs.map((x) => ({ key: x.key, label: x.label, type: x.type })) ?? []);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draftId, setDraftId] = useState("");
  const [improving, setImproving] = useState<number | null>(null);
  const now = JSON.stringify({ name, description, steps, practiceArea, inputs });
  const [opened] = useState(now);
  useEffect(() => onEdited?.(now !== opened), [now, opened, onEdited]);
  const keys = inputs.map((x) => inputName(x));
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
        <div className="grid2">
          <div className="field">
            <label htmlFor="wf-name">Name</label>
            <input id="wf-name" type="text" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
          </div>
          <div className="field">
            <label htmlFor="wf-area">Practice area</label>
            <Select id="wf-area" value={practiceArea} onChange={(v) => setPracticeArea(v as PracticeArea)} options={PRACTICE_AREAS.map((a) => ({ value: a, label: a }))} />
          </div>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="wf-desc">Description</label>
          <input id="wf-desc" type="text" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
        </div>
      </div>
      <div className="card">
        <h2>
          <LogIn size={16} /> Inputs
        </h2>
        <p className="small muted">
          What the person running this gives it. {inputs.length === 0 ? <>With none, a run asks for one file or pasted text, called <code>{"{{input}}"}</code>.</> : "Use each one in a prompt by the name beside it."}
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
            <Select value={x.type} onChange={(v) => setInput(i, { type: v as InputType })} aria-label={`Input ${i + 1} type`} options={INPUT_TYPES.map((t) => ({ value: t, label: INPUT_TYPE_LABEL[t] }))} />
            <code className="wf-input-key">{`{{${inputName(x)}}}`}</code>
            <button type="button" className="icon-btn" onClick={() => setInputs((xs) => xs.filter((_, j) => j !== i))} aria-label={`Remove input ${i + 1}`} title="Remove">
              <X size={15} />
            </button>
          </div>
        ))}
        <button type="button" className="btn secondary sm" disabled={inputs.length >= MAX_INPUTS} onClick={() => setInputs((xs) => [...xs, { label: "", type: "file" }])}>
          <Plus size={14} /> Add input
        </button>
      </div>
      <h2 className="section-title flush">
        <Layers size={17} /> Steps
      </h2>
      <p className="small muted wf-steps-note">
        They run in order. In a prompt, <code>{"{{previous}}"}</code> is what the step before wrote.
      </p>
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
              <div className="row wf-step-head">
                <span className={`node-ic ${["purple", "orange", "green", "blue"][i % 4]}`}>{i + 1}</span>
                <input
                  type="text"
                  value={s.title}
                  onChange={(e) => update(i, { title: e.target.value })}
                  placeholder="Step title"
                  aria-label={`Step ${i + 1} title`}
                  required
                  maxLength={120}
                />
                <button type="button" className="icon-btn" onClick={() => setImproving(improving === i ? null : i)} aria-label={`Improve step ${i + 1}`} aria-expanded={improving === i} title="Rewrite this prompt with AI">
                  <Sparkles size={15} />
                </button>
                <button type="button" className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move step ${i + 1} up`} title="Move up">
                  <ArrowUp size={15} />
                </button>
                <button type="button" className="icon-btn" disabled={i === steps.length - 1} onClick={() => move(i, 1)} aria-label={`Move step ${i + 1} down`} title="Move down">
                  <ArrowDown size={15} />
                </button>
                <button type="button" className="icon-btn" disabled={steps.length === 1} onClick={() => setSteps((x) => x.filter((_, j) => j !== i))} aria-label={`Remove step ${i + 1}`} title="Remove">
                  <X size={15} />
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
        <button type="button" className="btn secondary sm wf-add-step" disabled={steps.length >= 10} onClick={() => setSteps((s) => [...s, { title: "", prompt: "{{previous}}" }])}>
          <Plus size={14} /> Add step
        </button>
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
        <span className="spacer" />
        <button className="btn" type="submit" disabled={busy || issues.length > 0}>
          <Save size={15} /> {busy ? "Saving..." : "Save workflow"}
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
      <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should change? e.g. Put the dates in a table" aria-label="What to change" onKeyDown={(e) => { if (e.key !== "Enter") return; e.preventDefault(); if (!busy && note.trim()) void run(); }} maxLength={2000} />
      <button type="button" className="btn sm" disabled={busy || !note.trim()} onClick={run}>
        {busy ? "Rewriting..." : "Rewrite prompt"}
      </button>
    </div>
  );
}
