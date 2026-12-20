"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { Icon } from "./Icon";

const STATUS_LABELS: Record<string, string> = {
  intake: "Intake",
  records: "Gathering records",
  drafting: "Drafting demand",
  sent: "Demand sent",
  settled: "Settled",
  closed: "Closed",
};

type MatterValues = Partial<Record<"title" | "client_name" | "incident" | "incident_date" | "state" | "insurer" | "claim_number" | "policy_limit" | "sol_date", string | null>>;

/** Create a matter, or edit one when matterId and values are given. */
export function MatterForm({ matterId, values = {}, onDone }: { matterId?: string; values?: MatterValues; onDone?: () => void }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = Object.fromEntries(new FormData(e.currentTarget).entries());
      if (matterId) {
        await api(`/api/matters/${matterId}`, { method: "PATCH", body });
        setBusy(false);
        router.refresh();
        onDone?.();
      } else {
        const res = await api<{ id: string }>("/api/matters", { body });
        router.push(`/matters/${res.id}`);
      }
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const field = (name: string, label: string, opts: { type?: string; placeholder?: string; required?: boolean; hint?: string } = {}) => (
    <div className="field">
      <label htmlFor={`m-${name}`}>{label}</label>
      <input
        id={`m-${name}`}
        name={name}
        type={opts.type ?? "text"}
        placeholder={opts.placeholder}
        required={opts.required}
        defaultValue={values[name as keyof MatterValues] ?? ""}
      />
      {opts.hint && <div className="hint">{opts.hint}</div>}
    </div>
  );

  return (
    <form onSubmit={onSubmit}>
      {error && <div className="alert error">{error}</div>}
      <div className="grid-2">
        {field("title", "Case name", { placeholder: "e.g. Reyes v. Pacific Mutual", required: true })}
        {field("client_name", "Client name", { placeholder: "e.g. Jordan Reyes", required: true })}
      </div>
      <div className="field">
        <label htmlFor="m-incident">What happened</label>
        <textarea id="m-incident" name="incident" defaultValue={values.incident ?? ""} placeholder="e.g. Rear-ended at a red light on Mission St. The other driver was cited." style={{ minHeight: 64 }} />
        <div className="hint">A sentence or two is plenty. The AI uses this to write the liability section.</div>
      </div>
      <div className="grid-2">
        {field("incident_date", "Date of loss", { type: "date" })}
        {field("state", "State", { placeholder: "e.g. California" })}
        {field("insurer", "Insurance company", { placeholder: "e.g. Pacific Mutual" })}
        {field("claim_number", "Claim number")}
        {field("policy_limit", "Policy limit", { placeholder: "e.g. 100000" })}
        {field("sol_date", "Statute of limitations date", {
          type: "date",
          hint: "Deadlines vary by state and claim type, so it helps to confirm this one yourself.",
        })}
      </div>
      <button className="btn" type="submit" disabled={busy}>
        {busy ? "Saving..." : matterId ? "Save details" : "Create matter"}
      </button>
    </form>
  );
}

export function StatusSelect({ matterId, status }: { matterId: string; status: string }) {
  const router = useRouter();
  const [value, setValue] = useState(status);
  async function change(next: string) {
    setValue(next);
    try {
      await api(`/api/matters/${matterId}`, { method: "PATCH", body: { status: next } });
      router.refresh();
    } catch (err) {
      setValue(status);
      window.alert((err as Error).message);
    }
  }
  return (
    <select aria-label="Matter status" value={value} onChange={(e) => change(e.target.value)} style={{ padding: "4px 8px", width: "auto" }}>
      {Object.entries(STATUS_LABELS).map(([k, label]) => (
        <option key={k} value={k}>
          {label}
        </option>
      ))}
    </select>
  );
}

export function statusLabel(s: string): string {
  return STATUS_LABELS[s] ?? s;
}

/** Reads unread documents into the chronology, a few per request, until all are done. */
export function BuildChronology({ matterId, unread, total }: { matterId: string; unread: number; total: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  async function run(rebuild: boolean) {
    if (rebuild && !window.confirm("Read every document again? This replaces the current chronology, including facts you've checked or removed.")) return;
    setBusy(true);
    setError("");
    try {
      for (let i = 0; i < 200; i++) {
        const r = await api<{ processed: number; remaining: number; error: string | null }>(`/api/matters/${matterId}/chronology`, {
          body: { rebuild: rebuild && i === 0 },
        });
        router.refresh();
        if (r.error) throw new Error(r.error);
        setProgress(r.remaining ? `${r.remaining} ${r.remaining === 1 ? "document" : "documents"} left...` : "");
        if (!r.remaining || !r.processed) break;
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      setProgress("");
      router.refresh();
    }
  }

  return (
    <div>
      <div className="row">
        <button className="btn" onClick={() => run(false)} disabled={busy || unread === 0}>
          <Icon name="sparkle" />
          {busy ? "Reading records..." : unread ? `Build chronology (${unread} new)` : "Chronology is up to date"}
        </button>
        {total > 0 && (
          <button className="btn secondary" onClick={() => run(true)} disabled={busy}>
            Rebuild from scratch
          </button>
        )}
        {progress && <span className="muted small">{progress}</span>}
      </div>
      {error && <div className="alert error" style={{ marginTop: 10 }}>{error}</div>}
    </div>
  );
}

export function FactActions({ factId, needsReview }: { factId: string; needsReview: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      router.refresh();
    } catch (err) {
      window.alert((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
      <button
        className="btn ghost sm"
        disabled={busy}
        title={needsReview ? "Mark as checked" : "Flag for review"}
        onClick={() => act(() => api(`/api/facts/${factId}`, { method: "PATCH", body: { needs_review: !needsReview } }))}
      >
        <Icon name={needsReview ? "check" : "flag"} />
        {needsReview ? "Mark checked" : "Flag"}
      </button>
      <button
        className="btn ghost sm"
        disabled={busy}
        title="Remove this fact"
        onClick={() => window.confirm("Remove this fact from the chronology?") && act(() => api(`/api/facts/${factId}`, { method: "DELETE" }))}
      >
        Remove
      </button>
    </div>
  );
}

export function EditMatter({ matterId, values }: { matterId: string; values: MatterValues }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn secondary sm" onClick={() => setOpen(!open)}>
        <Icon name="pen" />
        {open ? "Close" : "Edit details"}
      </button>
      {open && (
        <div className="card" style={{ marginTop: 12, flexBasis: "100%" }}>
          <MatterForm matterId={matterId} values={values} onDone={() => setOpen(false)} />
        </div>
      )}
    </>
  );
}
