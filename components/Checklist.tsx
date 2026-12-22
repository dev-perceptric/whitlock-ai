"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Banknote, Download, FileText, Handshake, Landmark, ListChecks, PenLine, Plus, SquareCheck, Trash2, type LucideIcon } from "lucide-react";
import { api } from "@/lib/client";
import { useAction } from "./Matters";
import { Select } from "./Select";
import { confirmBox } from "./Confirm";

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
const KIND_ICON: Record<Kind, LucideIcon> = { document: FileText, signature: PenLine, consent: Handshake, filing: Landmark, payment: Banknote, condition: SquareCheck };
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
      <button type="button" className="btn secondary" onClick={build} disabled={busy} aria-busy={busy} data-testid="checklist-build" title="For purchase agreements">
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
  const Icon = KIND_ICON[i.kind];
  return (
    <tr data-testid="checklist-row" id={`item-${i.id}`} className={i.status === "done" || i.status === "waived" ? "closed" : ""}>
      <td>
        <div className="term-name">
          <span title={KIND_LABEL[i.kind]}>
            <Icon size={15} aria-hidden />
            <span className="sr-only">{KIND_LABEL[i.kind]}: </span>
          </span>
          <div>
            {i.item}
            {(i.section || i.quote) && (
              <div className="small muted">
                {i.section && (
                  <Link href={docLink} data-testid="checklist-section" title="Open the agreement here">
                    § {i.section}
                  </Link>
                )}{" "}
                {i.quote && <>“{i.quote}”</>}
              </div>
            )}
          </div>
        </div>
      </td>
      <td>
        {canEdit ? (
          <input className="cell-input" value={party} onChange={(e) => setParty(e.target.value)} onBlur={() => party !== i.party && onChange(i.id, { party })} aria-label={`Responsible for item ${n}`} />
        ) : (
          i.party
        )}
      </td>
      <td>
        {canEdit ? (
          <Select
            value={i.status}
            onChange={(v) => onChange(i.id, { status: v as Status })}
            aria-label={`Status of item ${n}`}
            data-testid="checklist-status"
            className={`status-${STATUS_TONE[i.status]}`}
            options={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
          />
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
          <button className="icon-btn" onClick={() => onRemove(i.id)} aria-label={`Remove item ${n}`} title="Remove">
            <Trash2 size={15} />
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
      if (!(await confirmBox("Delete this checklist?", "Delete"))) return;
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
        <Select
          value={kind}
          onChange={(v) => setKind(v as Kind | "")}
          aria-label="Filter by type"
          options={[{ value: "", label: "All types" }, ...KINDS.filter((k) => list.items.some((i) => i.kind === k)).map((k) => ({ value: k, label: `${KIND_LABEL[k]} (${list.items.filter((i) => i.kind === k).length})` }))]}
        />
        <Select
          value={status}
          onChange={(v) => setStatus(v as Status | "")}
          aria-label="Filter by status"
          options={[{ value: "", label: "Any status" }, ...STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))]}
        />
        <a className="btn secondary" href={`/api/checklists/${list.id}/export`}>
          <Download size={15} /> CSV
        </a>
        {canEdit && (
          <button className="icon-btn" onClick={removeAll} aria-label="Delete checklist" title="Delete checklist">
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {error && <div className="alert error">{error}</div>}
      <div>
        <table className="dtable check-table stack-rows">
          <thead>
            <tr>
              <th>Item</th>
              <th>Responsible</th>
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
          <Select value={adding.kind} onChange={(v) => setAdding({ ...adding, kind: v as Kind })} aria-label="New item type" options={KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} />
          <input value={adding.party} onChange={(e) => setAdding({ ...adding, party: e.target.value })} placeholder="Responsible" aria-label="New item responsible" maxLength={80} />
          <button className="btn" disabled={busy}>
            <Plus size={15} /> Add
          </button>
        </form>
      )}
    </div>
  );
}
