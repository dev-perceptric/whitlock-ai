"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

type Step = { title: string; prompt: string };

export function WorkflowEditor({
  id,
  initial,
}: {
  id?: string;
  initial?: { name: string; description: string; steps: Step[] };
}) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [steps, setSteps] = useState<Step[]>(
    initial?.steps ?? [{ title: "", prompt: "{{input}}" }],
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
          body: { name, description, steps },
        });
        router.push(`/workflows/${id}`);
      } else {
        const r = await api<{ id: string }>("/api/workflows", {
          body: { name, description, steps },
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
      <div className="alert info">
        In a prompt, <code>{"{{input}}"}</code> is the document or text you run
        the workflow on, and <code>{"{{previous}}"}</code> is the output of the
        step before. Steps run in order.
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
