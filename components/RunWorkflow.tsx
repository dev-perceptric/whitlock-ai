"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Clock, FileText, ListChecks, Play, Type } from "lucide-react";
import { MatterSelect } from "./MatterSelect";
import { api } from "@/lib/client";
import type { InputType, WorkflowInput } from "@/lib/templates";
import { Select } from "./Select";

type Doc = { id: string; filename: string; vault_name: string; pages: number };
type Vault = { id: string; name: string; files: number; pages: number };
type Value = { documentId?: string; documentIds?: string[]; vaultId?: string; text?: string };

const SECONDS_PER_STEP = 20;
const SECONDS_PER_PAGE = 2;
const CHARS_PER_PAGE = 3000;
const SECONDS_PER_MINUTE = 60;
const MIN_FILES = 2;
const MAX_FILES = 10;

type Ctx = { docs: Doc[]; vaults: Vault[] };

/** Pages an input adds to each step, for the time estimate. */
const PAGES: Record<InputType, (v: Value, c: Ctx) => number> = {
  file: (v, c) => (v.documentId ? (c.docs.find((d) => d.id === v.documentId)?.pages ?? 1) : Math.ceil((v.text ?? "").length / CHARS_PER_PAGE)),
  files: (v, c) => (v.documentIds ?? []).reduce((n, id) => n + (c.docs.find((d) => d.id === id)?.pages ?? 1), 0),
  vault: (v, c) => c.vaults.find((x) => x.id === v.vaultId)?.pages ?? 0,
  text: () => 0,
};

/** What the plan screen shows for each input. */
const SUMMARY: Record<InputType, (v: Value, c: Ctx) => string> = {
  file: (v, c) => (v.documentId ? (c.docs.find((d) => d.id === v.documentId)?.filename ?? "") : `Pasted text (${(v.text ?? "").length.toLocaleString("en-US")} characters)`),
  files: (v, c) => (v.documentIds ?? []).map((id) => c.docs.find((d) => d.id === id)?.filename ?? "").join(", "),
  vault: (v, c) => {
    const vault = c.vaults.find((x) => x.id === v.vaultId);
    return vault ? `${vault.name} (${vault.files} files)` : "";
  },
  text: (v) => v.text ?? "",
};

/** Why an input is not ready yet, or "" when it is. */
const MISSING: Record<InputType, (v: Value) => string> = {
  file: (v) => (v.documentId || (v.text ?? "").trim() ? "" : "choose a file or paste text"),
  files: (v) => ((v.documentIds ?? []).length >= MIN_FILES ? "" : `choose at least ${MIN_FILES} files`),
  vault: (v) => (v.vaultId ? "" : "choose a Vault"),
  text: (v) => ((v.text ?? "").trim() ? "" : "write an answer"),
};

function estimate(stepCount: number, pages: number): string {
  const minutes = Math.max(1, Math.ceil((stepCount * (SECONDS_PER_STEP + pages * SECONDS_PER_PAGE)) / SECONDS_PER_MINUTE));
  return minutes === 1 ? "About 1 minute" : `About ${minutes} minutes`;
}

function FileInput({ input, value, docs, set }: { input: WorkflowInput; value: Value; docs: Doc[]; set: (v: Value) => void }) {
  const [mode, setMode] = useState<"doc" | "text">(docs.length && value.text === undefined ? "doc" : "text");
  // Each side keeps what it had, so looking at the other one loses nothing.
  const [other, setOther] = useState<Value>({});
  const switchTo = (next: "doc" | "text") => {
    if (next === mode) return;
    setMode(next);
    setOther(value);
    set(next === "doc" ? { documentId: other.documentId ?? docs[0]?.id } : { text: other.text ?? "" });
  };
  const pickDoc = mode === "doc";
  return (
    <>
      <div className="seg" style={{ marginBottom: 8 }}>
        <button type="button" className={pickDoc ? "on" : ""} disabled={!docs.length} onClick={() => switchTo("doc")}>
          <FileText size={13} /> Vault file
        </button>
        <button type="button" className={pickDoc ? "" : "on"} onClick={() => switchTo("text")}>
          <Type size={13} /> Paste text
        </button>
      </div>
      {pickDoc && (
        <Select value={value.documentId ?? ""} onChange={(v) => set({ documentId: v })} aria-label={input.label} options={docs.map((d) => ({ value: d.id, label: `${d.vault_name} / ${d.filename}` }))} />
      )}
      {!pickDoc && (
        <textarea value={value.text ?? ""} onChange={(e) => set({ text: e.target.value })} placeholder="Paste the document text here..." style={{ minHeight: 120 }} aria-label={input.label} />
      )}
    </>
  );
}

function FilesInput({ input, value, docs, set }: { input: WorkflowInput; value: Value; docs: Doc[]; set: (v: Value) => void }) {
  const chosen = value.documentIds ?? [];
  const toggle = (id: string) => set({ documentIds: chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id] });
  return (
    <>
      <div className="file-pick" role="group" aria-label={input.label}>
        {docs.length === 0 && <div className="small muted">No ready files in your Vaults.</div>}
        {docs.map((d) => (
          <label key={d.id}>
            <input type="checkbox" checked={chosen.includes(d.id)} disabled={!chosen.includes(d.id) && chosen.length >= MAX_FILES} onChange={() => toggle(d.id)} />
            <span className="ellipsis">
              {d.vault_name} / {d.filename}
            </span>
          </label>
        ))}
      </div>
      <div className="hint">
        {chosen.length} chosen · pick {MIN_FILES} to {MAX_FILES}
      </div>
    </>
  );
}

/** Fill in the inputs, check the plan, then run. */
export function RunWorkflow({
  workflowId,
  steps,
  inputs,
  docs,
  vaults,
}: {
  workflowId: string;
  steps: string[];
  inputs: WorkflowInput[];
  docs: Doc[];
  vaults: Vault[];
}) {
  const router = useRouter();
  const first = (t: InputType): Value => {
    const starts: Record<InputType, Value> = {
      file: docs.length ? { documentId: docs[0].id } : { text: "" },
      files: { documentIds: [] },
      vault: { vaultId: vaults[0]?.id },
      text: { text: "" },
    };
    return starts[t];
  };
  const [values, setValues] = useState<Record<string, Value>>(() => Object.fromEntries(inputs.map((x) => [x.key, first(x.type)])));
  const [stage, setStage] = useState<"form" | "plan">("form");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [matter, setMatter] = useState("");
  const ctx: Ctx = { docs, vaults };
  const set = (key: string) => (v: Value) => setValues((all) => ({ ...all, [key]: v }));
  const missing = inputs.map((x) => ({ label: x.label, why: MISSING[x.type](values[x.key] ?? {}) })).filter((m) => m.why);
  const pages = inputs.reduce((n, x) => n + PAGES[x.type](values[x.key] ?? {}, ctx), 0);

  async function run() {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ runId: string }>(`/api/workflows/${workflowId}/run`, { body: { inputs: values, matterId: matter || null } });
      router.push(`/workflows/runs/${r.runId}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const controls: Record<InputType, (x: WorkflowInput) => React.ReactNode> = {
    file: (x) => <FileInput input={x} value={values[x.key] ?? {}} docs={docs} set={set(x.key)} />,
    files: (x) => <FilesInput input={x} value={values[x.key] ?? {}} docs={docs} set={set(x.key)} />,
    vault: (x) => (
      <Select
        value={values[x.key]?.vaultId ?? ""}
        onChange={(v) => set(x.key)({ vaultId: v })}
        aria-label={x.label}
        options={[...(vaults.length === 0 ? [{ value: "", label: "No Vaults yet" }] : []), ...vaults.map((v) => ({ value: v.id, label: `${v.name} (${v.files} files)` }))]}
      />
    ),
    text: (x) => <textarea value={values[x.key]?.text ?? ""} onChange={(e) => set(x.key)({ text: e.target.value })} maxLength={5000} style={{ minHeight: 70 }} aria-label={x.label} />,
  };

  if (stage === "plan") {
    return (
      <div>
        {error && <div className="alert error">{error}</div>}
        <div className="menu-label" style={{ padding: "0 0 4px" }}>
          Inputs
        </div>
        <ul className="plan-list">
          {inputs.map((x) => (
            <li key={x.key}>
              <span className="plan-k">{x.label}</span>
              <span className="ellipsis">{SUMMARY[x.type](values[x.key] ?? {}, ctx)}</span>
            </li>
          ))}
        </ul>
        <div className="menu-label" style={{ padding: "0 0 4px" }}>
          Steps
        </div>
        <ul className="plan-list">
          {steps.map((s, i) => (
            <li key={i}>
              <span className="plan-k">Step {i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ul>
        <div className="plan-time">
          <Clock size={14} /> {estimate(steps.length, pages)}. It keeps running if you close this page.
        </div>
        <div className="row">
          <button type="button" className="btn secondary" onClick={() => setStage("form")} disabled={busy}>
            <ArrowLeft size={14} /> Back
          </button>
          <span className="spacer" />
          <button type="button" className="btn" onClick={run} disabled={busy}>
            <Play size={14} /> {busy ? "Starting..." : "Run workflow"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setStage("plan");
      }}
    >
      {inputs.map((x) => (
        <div className="run-input" key={x.key}>
          <label>{x.label}</label>
          {controls[x.type](x)}
        </div>
      ))}
      <MatterSelect id="run-matter" value={matter} onChange={setMatter} label="File under matter (optional)" />
      {missing.length > 0 && (
        <div className="hint">
          Still needed: {missing.map((m) => `${m.label} (${m.why})`).join(", ")}
        </div>
      )}
      <button className="btn" type="submit" style={{ width: "100%", marginTop: 12 }} disabled={missing.length > 0}>
        <ListChecks size={14} /> Review plan
      </button>
    </form>
  );
}
