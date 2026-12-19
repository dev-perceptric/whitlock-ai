"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download, ListChecks, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { useAction } from "./Matters";

type Kind = "document" | "signature" | "consent" | "filing" | "payment" | "condition";
type Status = "open" | "requested" | "received" | "done" | "waived";
export type CheckItem = {
  id: string;
  item: string;
  kind: Kind;
  party: string;
  section: string;
  quote: string;
  page: number | null;
  status: Status;
  notes: string;
};
export type CheckList = { id: string; document_id: string; vault_id: string; filename: string; title: string; items: CheckItem[] };

const KINDS: Kind[] = ["document", "signature", "consent", "filing", "payment", "condition"];
const STATUSES: Status[] = ["open", "requested", "received", "done", "waived"];
const KIND_LABEL: Record<Kind, string> = { document: "Document", signature: "Signature", consent: "Consent", filing: "Filing", payment: "Payment", condition: "Condition" };
const STATUS_LABEL: Record<Status, string> = { open: "Open", requested: "Requested", received: "Received", done: "Done", waived: "Waived" };
const STATUS_TONE: Record<Status, string> = { open: "", requested: "amber", received: "amber", done: "green", waived: "" };
const PERCENT = 100;

/** On an agreement: build a closing checklist, or open one built before. */
export function ChecklistButton({ documentId, vaultId, existing }: { documentId: string; vaultId: string; existing: { id: string; items: number; closed: number }[] }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const build = () =>
    run(async () => {
      const r = await api<{ checklistId: string }>(`/api/documents/${documentId}/checklist`, { body: {} });
      router.push(`/vault/${vaultId}/checklists/${r.checklistId}`);
    });
  const last = existing[0];
  if (last)
    return (
      <Link className="btn secondary" href={`/vault/${vaultId}/checklists/${last.id}`} data-testid="checklist-open">
        <ListChecks size={15} /> Closing checklist ({last.closed}/{last.items})
      </Link>
    );
  return (
    <>
      <button type="button" className="btn secondary" onClick={build} disabled={busy} data-testid="checklist-build" title="For purchase agreements">
        <ListChecks size={15} /> {busy ? "Building checklist..." : "Closing checklist"}
      </button>
      {error && <span className="error-text small">{error}</span>}
    </>
  );
}

function Row({ i, n, list, canEdit, onChange, onRemove }: { i: CheckItem; n: number; list: CheckList; canEdit: boolean; onChange: (id: string, patch: Partial<CheckItem>) => void; onRemove: (id: string) => void }) {
  const [notes, setNotes] = useState(i.notes);
  const [party, setParty] = useState(i.party);
  const docLink = `/vault/${list.vault_id}/documents/${list.document_id}${i.page ? `?page=${i.page}` : ""}`;
  return (
    <tr data-testid="checklist-row" id={`item-${i.id}`} className={i.status === "done" || i.status === "waived" ? "closed" : ""}>
      <td className="muted small">{n}</td>
      <td>
        <div>{i.item}</div>
        {i.quote && <div className="small muted check-quote">“{i.quote}”</div>}
      </td>
      <td>
        <span className="pill">{KIND_LABEL[i.kind]}</span>
      </td>
      <td>
        {canEdit ? (
          <input className="cell-input" value={party} onChange={(e) => setParty(e.target.value)} onBlur={() => party !== i.party && onChange(i.id, { party })} aria-label={`Responsible for item ${n}`} />
        ) : (
          i.party
        )}
      </td>
      <td className="nowrap">
        {i.section ? (
          <Link href={docLink} data-testid="checklist-section">
            § {i.section}
          </Link>
        ) : (
          <span className="muted">Added</span>
        )}
      </td>
      <td>
        {canEdit ? (
          <select value={i.status} onChange={(e) => onChange(i.id, { status: e.target.value as Status })} aria-label={`Status of item ${n}`} data-testid="checklist-status" className={`status-${STATUS_TONE[i.status]}`}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        ) : (
          <span className={`pill ${STATUS_TONE[i.status]}`}>{STATUS_LABEL[i.status]}</span>
        )}
      </td>
      <td>
        {canEdit ? (
          <input className="cell-input" value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== i.notes && onChange(i.id, { notes })} placeholder="Notes" aria-label={`Notes for item ${n}`} />
        ) : (
          i.notes
        )}
      </td>
      <td>
        {canEdit && (
          <button className="btn ghost sm" onClick={() => onRemove(i.id)} aria-label={`Remove item ${n}`}>
            <Trash2 size={13} />
          </button>
        )}
      </td>
    </tr>
  );
}

/** The checklist as an editable table: status, who is responsible and notes per item. */
export function ChecklistTable({ initial, canEdit }: { initial: CheckList; canEdit: boolean }) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [kind, setKind] = useState<Kind | "">("");
  const [status, setStatus] = useState<Status | "">("");
  const [adding, setAdding] = useState({ item: "", kind: "document" as Kind, party: "" });
  const { busy, error, run } = useAction();

  const change = (id: string, patch: Partial<CheckItem>) =>
    run(async () => {
      const r = await api<{ item: CheckItem }>(`/api/checklist-items/${id}`, { method: "PATCH", body: patch });
      setList((l) => ({ ...l, items: l.items.map((x) => (x.id === id ? r.item : x)) }));
    });
  const remove = (id: string) =>
    run(async () => {
      await api(`/api/checklist-items/${id}`, { method: "DELETE" });
      setList((l) => ({ ...l, items: l.items.filter((x) => x.id !== id) }));
    });
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    return run(async () => {
      const r = await api<{ checklist: CheckList }>(`/api/checklists/${list.id}/items`, { body: adding });
      setList(r.checklist);
      setAdding({ item: "", kind: adding.kind, party: "" });
    });
  };
  const removeAll = () =>
    run(async () => {
      if (!window.confirm("Delete this checklist?")) return;
      await api(`/api/checklists/${list.id}`, { method: "DELETE" });
      router.push(`/vault/${list.vault_id}/documents/${list.document_id}`);
    });

  const shown = list.items.filter((i) => (!kind || i.kind === kind) && (!status || i.status === status));
  const closed = list.items.filter((i) => i.status === "done" || i.status === "waived").length;
  const pct = list.items.length ? Math.round((closed / list.items.length) * PERCENT) : 0;
  return (
    <div data-testid="checklist">
      <div className="row check-bar">
        <div className="check-progress" aria-label={`${closed} of ${list.items.length} closed`}>
          <div style={{ width: `${pct}%` }} />
        </div>
        <span className="small" data-testid="checklist-progress">
          {closed} of {list.items.length} done or waived
        </span>
        <span className="spacer" />
        <select value={kind} onChange={(e) => setKind(e.target.value as Kind | "")} aria-label="Filter by type">
          <option value="">All types</option>
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]} ({list.items.filter((i) => i.kind === k).length})
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as Status | "")} aria-label="Filter by status">
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <a className="btn secondary" href={`/api/checklists/${list.id}/export`}>
          <Download size={15} /> CSV
        </a>
        {canEdit && (
          <button className="btn ghost" onClick={removeAll} aria-label="Delete checklist">
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {error && <div className="alert error">{error}</div>}
      <div className="card check-card">
        <table className="dtable check-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Item</th>
              <th>Type</th>
              <th>Responsible</th>
              <th>Section</th>
              <th>Status</th>
              <th>Notes</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((i) => (
              <Row key={i.id} i={i} n={list.items.indexOf(i) + 1} list={list} canEdit={canEdit} onChange={change} onRemove={remove} />
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="muted small">No items match.</p>}
      </div>
      {canEdit && (
        <form className="row check-add" onSubmit={add}>
          <input value={adding.item} onChange={(e) => setAdding({ ...adding, item: e.target.value })} placeholder="Add an item" aria-label="New item" required maxLength={300} />
          <select value={adding.kind} onChange={(e) => setAdding({ ...adding, kind: e.target.value as Kind })} aria-label="New item type">
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
          <input value={adding.party} onChange={(e) => setAdding({ ...adding, party: e.target.value })} placeholder="Responsible" aria-label="New item responsible" maxLength={80} />
          <button className="btn" disabled={busy}>
            <Plus size={15} /> Add
          </button>
        </form>
      )}
    </div>
  );
}
