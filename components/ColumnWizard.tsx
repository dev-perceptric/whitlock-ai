"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookCheck, Calendar, CircleDot, DollarSign, Hash, List, Plus, Quote, Sparkles, ToggleLeft, Type, type LucideIcon } from "lucide-react";
import { api } from "@/lib/client";
import { KIND_LABEL, KINDS, type ColumnKind } from "@/lib/presets";
import { Choices } from "./Choices";
import { Wizard } from "./Wizard";

export type Column = { id: string; label: string; question: string; kind: string; options: string[] };
/** A playbook's own questions can be longer, and keep their length. */
const QUESTION_MAX = 1000;

type Draft = { label: string; question: string; kind: ColumnKind; options: string };

export const KIND_ICON: Record<ColumnKind, LucideIcon> = {
  text: Type,
  verbatim: Quote,
  date: Calendar,
  money: DollarSign,
  yes_no: ToggleLeft,
  number: Hash,
  list: List,
  tag: CircleDot,
  playbook: BookCheck,
};

const KIND_HINT: Record<ColumnKind, string> = {
  text: "One or two short sentences.",
  verbatim: "The clause word for word.",
  date: "One date, like March 4, 2024.",
  money: "One amount with its currency.",
  yes_no: "Yes or no, with a short reason.",
  number: "One number and its unit.",
  list: "Several items in one cell.",
  tag: "One of the choices you write, shown as a colored label.",
  playbook: "Checks one rule from a playbook.",
};

const MIN_OPTIONS = 2;
const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);
const PICKABLE = KINDS.filter((k) => k !== "playbook");

/** Add a column to a review table, or change one. */
export function ColumnWizard({ tableId, column, sets, onClose }: { tableId: string; column?: Column; sets: { id: string; name: string; description: string }[]; onClose: () => void }) {
  const router = useRouter();
  const [d, setD] = useState<Draft>({ label: column?.label ?? "", question: column?.question ?? "", kind: (column?.kind as ColumnKind) ?? "text", options: (column?.options ?? []).join("\n") });
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState("");
  const set = (patch: Partial<Draft>) => setD((old) => ({ ...old, ...patch }));

  async function send(run: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await run();
      router.refresh();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const save = () =>
    send(() => {
      const body = { label: d.label, question: d.question, kind: d.kind, options: lines(d.options) };
      return column ? api(`/api/review-columns/${column.id}`, { method: "PATCH", body }) : api(`/api/review-tables/${tableId}/columns`, { body });
    });

  async function suggest() {
    setWriting(true);
    setError("");
    try {
      const s = await api<{ question: string; kind: ColumnKind; options: string[] }>(`/api/review-tables/${tableId}/columns/suggest`, { body: { label: d.label } });
      set({ question: s.question, ...(column ? {} : { kind: s.kind, options: s.options.join("\n") }) });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setWriting(false);
    }
  }

  const rule = d.kind === "playbook";
  return (
    <Wizard
      title={column ? "Change column" : "Add column"}
      finish={column ? "Save column" : "Add column"}
      finishing="Saving..."
      busy={busy}
      error={error}
      editing={!!column}
      onFinish={() => void save()}
      onClose={onClose}
      data-testid="column-wizard"
      steps={[
        {
          name: "Name",
          title: column ? "What should this column be called?" : "What do you want to find in each file?",
          hint: "A short name works best, like Governing law or Change of control.",
          check: () => (d.label.trim() ? "" : "Please give the column a name."),
          body: (
            <>
              <div className="field">
                <label htmlFor="col-label">Column name</label>
                <input id="col-label" type="text" value={d.label} onChange={(e) => set({ label: e.target.value })} placeholder="Governing law" maxLength={60} autoComplete="off" />
              </div>
              {!column && sets.length > 0 && (
                <div className="field">
                  <label>Or add a ready-made set of columns</label>
                  <div className="row">
                    {sets.map((s) => (
                      <button key={s.id} type="button" className="chip" disabled={busy} title={s.description} onClick={() => void send(() => api(`/api/review-tables/${tableId}/columns`, { body: { preset: s.id } }))}>
                        <Plus size={12} /> {s.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ),
        },
        {
          name: "Question",
          title: "What should Whitlock ask each file?",
          hint: "A clear question gets a better answer. Say which details matter to you, such as the amount, the notice period or the exceptions.",
          check: () => (d.question.trim() ? "" : "Please write the question, or let Whitlock write it for you."),
          body: (
            <div className="field">
              <label htmlFor="col-q">Question</label>
              <textarea id="col-q" value={d.question} onChange={(e) => set({ question: e.target.value })} placeholder="Which law governs this agreement?" maxLength={Math.max(QUESTION_MAX, column?.question.length ?? 0)} rows={4} />
              <div>
                <button type="button" className="btn secondary sm" onClick={() => void suggest()} disabled={writing || !d.label.trim()} data-testid="col-suggest">
                  <Sparkles size={14} /> {writing ? "Writing..." : d.question.trim() ? "Write a new one for me" : "Write it for me"}
                </button>
              </div>
            </div>
          ),
        },
        {
          name: "Answer",
          title: "How should the answer look?",
          hint: rule ? "This column checks a playbook rule, so its format stays the same." : "The same format in every row makes the table easier to scan.",
          check: () => (d.kind === "tag" && lines(d.options).length < MIN_OPTIONS ? "Please add at least two choices, one on each line." : ""),
          body: rule ? null : (
            <>
              <Choices label="Answer format" value={d.kind} onChange={(kind) => set({ kind })} options={PICKABLE.map((k) => ({ value: k, label: KIND_LABEL[k], hint: KIND_HINT[k], icon: KIND_ICON[k] }))} />
              {d.kind === "tag" && (
                <div className="field gap-top">
                  <label htmlFor="col-options">Choices, one on each line</label>
                  <textarea id="col-options" value={d.options} onChange={(e) => set({ options: e.target.value })} placeholder={"Mutual\nOne-way\nNone"} rows={4} />
                </div>
              )}
            </>
          ),
        },
      ]}
    />
  );
}
