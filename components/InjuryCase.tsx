"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, HeartPulse, Pencil, PenLine, RotateCcw } from "lucide-react";
import { api } from "@/lib/client";
import { INJURY_STAGES, STAGE_LABEL } from "@/lib/injury-stages";
import { dollarsAndCents } from "@/lib/money";
import type { InjuryCase as Case, InjuryView } from "@/lib/injury";
import type { MatterDeadline } from "@/lib/matter-deadlines";
import { InjuryRecords } from "./InjuryRecords";
import { Modal } from "./Modal";
import { useAction } from "./Matters";

type VaultOption = { id: string; name: string };

const SOL_RED_DAYS = 90;
const SOL_AMBER_DAYS = 180;
const LONG_DATE: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" };

const niceDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", LONG_DATE) : "");

function solTone(days: number): string {
  if (days < SOL_RED_DAYS) return "red";
  return days < SOL_AMBER_DAYS ? "amber" : "green";
}

/** How long is left before the limitations date. */
export function SolBadge({ days }: { days: number }) {
  const text = days < 0 ? "Passed" : `${days} ${days === 1 ? "day" : "days"} left`;
  return (
    <span className={`pill ${solTone(days)}`} data-testid="sol-badge">
      {text}
    </span>
  );
}

/** Limitations dates on the Key dates page. */
export function CaseDeadlines({ items }: { items: MatterDeadline[] }) {
  if (!items.length) return null;
  return (
    <div className="card" data-testid="case-deadlines">
      <h2>Case deadlines</h2>
      <table className="dtable">
        <tbody>
          {items.map((d) => (
            <tr key={d.matter_id}>
              <td className="nowrap">{niceDate(d.due_on)}</td>
              <td>
                <Link href={`/matters/${d.matter_id}`}>{d.matter}</Link>
                <div className="muted small">Last day to file suit</div>
              </td>
              <td className="num">{d.done ? <span className="pill green">Suit filed</span> : <SolBadge days={d.days_left} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Add injury details to a matter that is already open. */
export function AddInjuryCase({ matterId, vaults }: { matterId: string; vaults: VaultOption[] }) {
  const [open, setOpen] = useState(false);
  const { busy, error, run } = useAction();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const vaultId = new FormData(e.currentTarget).get("vault_id");
    void run(async () => {
      await api(`/api/matters/${matterId}/injury`, { method: "PATCH", body: vaultId ? { vault_id: vaultId } : { new_vault: true } });
      setOpen(false);
    });
  };
  return (
    <>
      <button type="button" className="btn secondary" onClick={() => setOpen(true)} data-testid="injury-add">
        <HeartPulse size={15} /> Add injury case details
      </button>
      {open && (
        <Modal title="Add injury case details" onClose={() => setOpen(false)}>
          <form onSubmit={submit}>
            {error && <div className="alert error">{error}</div>}
            <div className="field">
              <label htmlFor="injury-vault">Which Vault holds the medical records?</label>
              <select id="injury-vault" name="vault_id" defaultValue={vaults[0]?.id ?? ""}>
                {vaults.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
                <option value="">Make a new Vault for them</option>
              </select>
              <div className="muted small">Files already read for facts will be read again, so their visits and bills are picked up too.</div>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn" disabled={busy}>
                {busy ? "Adding..." : "Add details"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function EditCase({ injury, vaults, onClose }: { injury: Case; vaults: VaultOption[]; onClose: () => void }) {
  const { busy, error, run } = useAction();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const { vault_id, ...body } = Object.fromEntries(new FormData(e.currentTarget).entries());
    void run(async () => {
      await api(`/api/matters/${injury.matter_id}/injury`, { method: "PATCH", body: vault_id && vault_id !== injury.vault_id ? { ...body, vault_id } : body });
      onClose();
    });
  };
  return (
    <Modal title="Edit case details" onClose={onClose}>
      <form onSubmit={submit} data-testid="injury-form">
        {error && <div className="alert error">{error}</div>}
        <div className="field">
          <label htmlFor="injury-stage">Stage</label>
          <select id="injury-stage" name="stage" defaultValue={injury.stage}>
            {INJURY_STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="injury-incident">What happened</label>
          <textarea id="injury-incident" name="incident" rows={3} maxLength={2000} defaultValue={injury.incident} placeholder="e.g. Rear-ended at a red light on Route 9" />
        </div>
        <div className="row">
          <div className="field grow">
            <label htmlFor="injury-date">Date of loss</label>
            <input id="injury-date" name="incident_date" type="date" defaultValue={injury.incident_date ?? ""} />
          </div>
          <div className="field grow">
            <label htmlFor="injury-state">State</label>
            <input id="injury-state" name="state" type="text" maxLength={60} defaultValue={injury.state} placeholder="e.g. Oregon" autoComplete="off" />
          </div>
        </div>
        <div className="row">
          <div className="field grow">
            <label htmlFor="injury-insurer">Insurance company</label>
            <input id="injury-insurer" name="insurer" type="text" maxLength={200} defaultValue={injury.insurer} autoComplete="off" />
          </div>
          <div className="field grow">
            <label htmlFor="injury-claim">Claim number</label>
            <input id="injury-claim" name="claim_number" type="text" maxLength={100} defaultValue={injury.claim_number} autoComplete="off" />
          </div>
        </div>
        <div className="row">
          <div className="field grow">
            <label htmlFor="injury-limit">Policy limit</label>
            <input id="injury-limit" name="policy_limit" type="text" maxLength={30} defaultValue={injury.policy_limit ?? ""} placeholder="e.g. $100,000" autoComplete="off" />
          </div>
          <div className="field grow">
            <label htmlFor="injury-sol">Limitations date</label>
            <input id="injury-sol" name="sol_date" type="date" defaultValue={injury.sol_date ?? ""} />
          </div>
        </div>
        <div className="muted small injury-note">Please enter the limitations date yourself. The rules differ by state and claim type, so it&apos;s worth a second check.</div>
        {!injury.vault_id && vaults.length > 0 && (
          <div className="field">
            <label htmlFor="injury-records">Records Vault</label>
            <select id="injury-records" name="vault_id" defaultValue="">
              <option value="">None</option>
              {vaults.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn" disabled={busy}>
            {busy ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** The injury case on a matter page: its details, how long is left to file suit, and what the records say. */
export function InjuryCaseCard({ injury, canEdit, solDaysLeft, records, vaults, note, letter }: InjuryView & { vaults: VaultOption[]; note: string; letter: { approved: number; total: number } | null }) {
  const [editing, setEditing] = useState(false);
  const { busy, error, run } = useAction();
  const setFiled = (sol_done: boolean) => run(async () => void (await api(`/api/matters/${injury.matter_id}/injury`, { method: "PATCH", body: { sol_done } })));
  const details: [string, React.ReactNode][] = [
    ["Date of loss", niceDate(injury.incident_date)],
    ["State", injury.state],
    ["Insurance company", injury.insurer],
    ["Claim number", injury.claim_number],
    ["Policy limit", injury.policy_limit ? dollarsAndCents(Number(injury.policy_limit)) : ""],
    [
      "Limitations date",
      injury.sol_date && (
        <>
          {niceDate(injury.sol_date)} {injury.sol_done ? <span className="pill green">Suit filed</span> : solDaysLeft !== null && <SolBadge days={solDaysLeft} />}
          {canEdit && (
            <button type="button" className="btn ghost sm" disabled={busy} onClick={() => setFiled(!injury.sol_done)} data-testid="injury-filed">
              {injury.sol_done ? <RotateCcw size={13} /> : <Check size={13} />} {injury.sol_done ? "Not filed yet" : "Mark suit filed"}
            </button>
          )}
        </>
      ),
    ],
  ];
  return (
    <div className="card" data-testid="injury-case">
      <div className="card-head">
        <h2>
          Injury case <span className="pill">{STAGE_LABEL[injury.stage]}</span>
        </h2>
        {canEdit && (
          <button type="button" className="btn ghost sm" onClick={() => setEditing(true)} data-testid="injury-edit">
            <Pencil size={14} /> Edit
          </button>
        )}
      </div>
      {error && <div className="alert error">{error}</div>}
      {injury.incident && <p className="injury-incident">{injury.incident}</p>}
      <dl className="injury-details">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || <span className="muted">Not set</span>}</dd>
          </div>
        ))}
      </dl>
      <div className="row injury-letter">
        {(canEdit || letter) && (
          <Link href={`/matters/${injury.matter_id}/demand`} className="btn secondary sm" data-testid="injury-letter">
            <PenLine size={14} /> {letter ? "Open the demand letter" : "Start the demand letter"}
          </Link>
        )}
        {letter && (
          <span className="muted small" data-testid="injury-letter-progress">
            {letter.approved} of {letter.total} sections approved
          </span>
        )}
        {injury.vault_id && (
          <Link href={`/vault/${injury.vault_id}`} className="btn ghost sm">
            Open the records Vault
          </Link>
        )}
      </div>
      {!injury.vault_id && <div className="muted small">No records Vault yet. {canEdit && "Pick one in Edit, so Whitlock can read the records."}</div>}
      {records && <InjuryRecords records={records} canEdit={canEdit} note={note} />}
      {editing && <EditCase injury={injury} vaults={vaults} onClose={() => setEditing(false)} />}
    </div>
  );
}
