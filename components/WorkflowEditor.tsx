"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { INPUT_TYPE_LABEL, INPUT_TYPES, PRACTICE_AREAS, type InputType, type PracticeArea, type WorkflowInput } from "@/lib/templates";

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
}: {
  id?: string;
  initial?: { name: string; description: string; steps: Step[]; practiceArea: PracticeArea; inputs: WorkflowInput[] };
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
    setBusy(true);
    setError("");
    try {
      if (id) {
        await api(`/api/workflows/${id}`, {
          method: "PUT",
          body: { name, description, steps, practiceArea, inputs },
        });
        router.push(`/workflows/${id}`);
      } else {
        const r = await api<{ id: string }>("/api/workflows", {
          body: { name, description, steps, practiceArea, inputs },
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
            <div className="node" style={{ maxWidth: "none", padding: 14 }}>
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
                style={{
                  minHeight: 140,
                  fontFamily: "var(--mono)",
                  fontSize: 13,
                }}
              />
            </div>
          </div>
        ))}
      </div>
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
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Saving..." : "Save workflow"}
        </button>
      </div>
    </form>
  );
}
