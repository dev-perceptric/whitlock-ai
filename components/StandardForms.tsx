"use client";

import { useState } from "react";
import { Columns2, FileCheck, Trash2, X } from "lucide-react";
import { api } from "@/lib/client";
import { useAction } from "./Matters";
import { Select } from "./Select";
import { Panel, Wizard } from "./Wizard";

type Form = { id: string; contract_type: string; filename: string };
type Clause = { clause: string; ours: string; theirs: string; difference: "same" | "changed" | "only_ours" | "only_theirs"; note: string };

const DIFF_LABEL: Record<Clause["difference"], string> = { same: "Same", changed: "Changed", only_ours: "Missing from theirs", only_theirs: "Added by them" };
const DIFF_PILL: Record<Clause["difference"], string> = { same: "green", changed: "amber", only_ours: "red", only_theirs: "amber" };

/** Admins mark this file as the firm's form for a contract type. */
export function MarkStandardForm({ documentId, current }: { documentId: string; current: string }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState(current);
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  const save = () => {
    void run(async () => {
      await api("/api/standard-forms", { body: { documentId, contractType: type } });
      setDone(true);
      setOpen(false);
    });
  };
  if (!open) {
    return (
      <button className="btn secondary" onClick={() => setOpen(true)} data-testid="mark-form">
        <FileCheck size={15} /> {done || current ? `Standard form: ${type}` : "Mark as standard form"}
      </button>
    );
  }
  return (
    <Wizard
      title="Mark as standard form"
      finish="Save"
      finishing="Saving..."
      busy={busy}
      error={error}
      onFinish={save}
      onClose={() => setOpen(false)}
      steps={[
        {
          name: "Type",
          title: "Make this the firm's standard form",
          hint: "Reviews of the other side's paper can then be set next to this file, clause by clause. There is one form per contract type.",
          check: () => (type.trim() ? "" : "Please say what type of contract this is."),
          body: (
            <div className="field">
              <label htmlFor="form-type">Contract type</label>
              <input id="form-type" type="text" value={type} placeholder="e.g. NDA" maxLength={80} autoComplete="off" aria-required="true" onChange={(e) => setType(e.target.value)} />
            </div>
          ),
        },
      ]}
    />
  );
}

/** Set this file next to one of the firm's standard forms. */
export function CompareWithForm({ documentId, forms }: { documentId: string; forms: Form[] }) {
  const [open, setOpen] = useState(false);
  const [formId, setFormId] = useState(forms[0]?.id ?? "");
  const [clauses, setClauses] = useState<Clause[] | null>(null);
  const { busy, error, run } = useAction();
  const compare = () =>
    run(async () => {
      const r = await api<{ clauses: Clause[] }>(`/api/documents/${documentId}/compare-form`, { body: { formId } });
      setClauses(r.clauses);
    }, false);
  const close = () => {
    setOpen(false);
    setClauses(null);
  };
  if (!forms.length) return null;
  if (!open) {
    return (
      <button className="btn secondary" onClick={() => setOpen(true)} data-testid="compare-form-open">
        <Columns2 size={15} /> Compare with our form
      </button>
    );
  }
  return (
    <Panel title="Compare with our standard form" onClose={close} wide>
      {error && <div className="alert error">{error}</div>}
      <div className="row">
        <Select value={formId} onChange={setFormId} aria-label="Standard form" options={forms.map((f) => ({ value: f.id, label: `${f.contract_type} · ${f.filename}` }))} />
        <button className="btn" onClick={compare} disabled={busy || !formId} data-testid="compare-form-run">
          {busy ? "Comparing each clause..." : "Compare"}
        </button>
      </div>
      {clauses && (
        <table className="dtable compare-table" data-testid="compare-form-result">
          <thead>
            <tr>
              <th>Clause</th>
              <th>Our form</th>
              <th>Their document</th>
            </tr>
          </thead>
          <tbody>
            {clauses.map((c, i) => (
              <tr key={i} data-testid="compare-row" data-difference={c.difference}>
                <td>
                  <strong>{c.clause}</strong>
                  <div>
                    <span className={`pill ${DIFF_PILL[c.difference]}`}>{DIFF_LABEL[c.difference]}</span>
                  </div>
                  {c.note && <div className="small muted">{c.note}</div>}
                </td>
                <td className="small">{c.ours || <span className="muted">Not in our form</span>}</td>
                <td className="small">{c.theirs || <span className="muted">Not in their document</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

/** The firm's forms, in the Library. Admins can stop using one. */
export function StandardFormList({ forms, admin }: { forms: (Form & { vault_id: string; document_id: string; author: string | null })[]; admin: boolean }) {
  const { busy, error, run } = useAction();
  const remove = (id: string) =>
    run(async () => {
      await api(`/api/standard-forms/${id}`, { method: "DELETE" });
    });
  if (!forms.length) {
    return <div className="muted small">No standard forms yet. Open a file in a Vault and use &quot;Mark as standard form&quot;.</div>;
  }
  return (
    <>
      {error && <div className="alert error">{error}</div>}
      <table className="dtable" data-testid="form-list">
        <tbody>
          {forms.map((f) => (
            <tr key={f.id}>
              <td>
                <strong>{f.contract_type}</strong>
              </td>
              <td>
                <a href={`/vault/${f.vault_id}/documents/${f.document_id}`}>{f.filename}</a>
              </td>
              <td className="small muted">{f.author ?? "Former member"}</td>
              <td>
                {admin && (
                  <button className="btn ghost" aria-label={`Stop using ${f.filename}`} onClick={() => remove(f.id)} disabled={busy}>
                    <Trash2 size={14} />
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
