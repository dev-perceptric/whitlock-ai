"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, HeartPulse, Pencil, PenLine, RotateCcw } from "lucide-react";
import { api } from "@/lib/client";
import { INJURY_STAGES, STAGE_LABEL } from "@/lib/injury-stages";
import { dollarsAndCents } from "@/lib/money";
import type { InjuryCase as Case, InjuryView } from "@/lib/injury";
import type { MatterDeadline } from "@/lib/matter-deadlines";
import type { RequestDeadline } from "@/lib/request-alerts";
import { InjuryRecords } from "./InjuryRecords";
import { Choices } from "./Choices";
import { badDate, DEADLINE_HINT, DeadlineField, IncidentFields, InsuranceFields, type InjuryText } from "./InjuryFields";
import { useAction } from "./Matters";
import { Wizard } from "./Wizard";

type VaultOption = { id: string; name: string };

const SOL_RED_DAYS = 90;
const SOL_AMBER_DAYS = 180;
const REPLY_SOON_DAYS = 7;
const daysText = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
const LONG_DATE: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" };

const niceDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", LONG_DATE) : "");

function solTone(days: number): string {
  if (days < SOL_RED_DAYS) return "red";
  return days < SOL_AMBER_DAYS ? "amber" : "green";
}

/** How long is left before the limitations date. */
export function SolBadge({ days }: { days: number }) {
  const text = days < 0 ? "Passed" : `${daysText(days)} left`;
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

/** Answers to records requests on the Key dates page. */
export function RequestsDue({ items }: { items: RequestDeadline[] }) {
  if (!items.length) return null;
  return (
    <div className="card" data-testid="requests-due">
      <h2>Records requests</h2>
      <table className="dtable">
        <tbody>
          {items.map((d) => (
            <tr key={`${d.matter_id}-${d.due_on}`}>
              <td className="nowrap">{niceDate(d.due_on)}</td>
              <td>
                <Link href={`/matters/${d.matter_id}?tab=requests`}>{d.matter}</Link>
                <div className="muted small">{d.requests === 1 ? "One provider still owes records" : `${d.requests} providers still owe records`}</div>
              </td>
              <td className="num">{d.days_left < 0 ? <span className="pill red">{daysText(-d.days_left)} late</span> : <span className={`pill ${d.days_left <= REPLY_SOON_DAYS ? "amber" : ""}`}>{d.days_left === 0 ? "Due today" : `${daysText(d.days_left)} left`}</span>}</td>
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
  const [vaultId, setVaultId] = useState(vaults[0]?.id ?? "");
  const { busy, error, run } = useAction();
  const save = () =>
    void run(async () => {
      await api(`/api/matters/${matterId}/injury`, { method: "PATCH", body: vaultId ? { vault_id: vaultId } : { new_vault: true } });
      setOpen(false);
    });
  return (
    <>
      <button type="button" className="btn secondary" onClick={() => setOpen(true)} data-testid="injury-add">
        <HeartPulse size={15} /> Add injury case details
      </button>
      {open && (
        <Wizard
          title="Add injury case details"
          finish="Add details"
          finishing="Adding..."
          busy={busy}
          error={error}
          onFinish={save}
          onClose={() => setOpen(false)}
          steps={[
            {
              name: "Records",
              title: "Which Vault holds the medical records?",
              hint: "Files already read for facts will be read again, so their visits and bills are picked up too.",
              body: <Choices label="Records Vault" value={vaultId} onChange={setVaultId} options={[...vaults.map((v) => ({ value: v.id, label: v.name })), { value: "", label: "Make a new Vault for them", hint: "The matter's team can see it." }]} />,
            },
          ]}
        />
      )}
    </>
  );
}

function EditCase({ injury, vaults, onClose }: { injury: Case; vaults: VaultOption[]; onClose: () => void }) {
  const { busy, error, run } = useAction();
  const [stage, setStage] = useState(injury.stage);
  const [vaultId, setVaultId] = useState("");
  const [text, setText] = useState<InjuryText>({
    incident: injury.incident,
    incident_date: injury.incident_date ?? "",
    state: injury.state,
    insurer: injury.insurer,
    claim_number: injury.claim_number,
    policy_limit: injury.policy_limit ?? "",
    sol_date: injury.sol_date ?? "",
  });
  const save = () =>
    void run(async () => {
      await api(`/api/matters/${injury.matter_id}/injury`, { method: "PATCH", body: { stage, ...text, ...(vaultId ? { vault_id: vaultId } : {}) } });
      onClose();
    });
  const needsVault = !injury.vault_id && vaults.length > 0;
  return (
    <Wizard
      title="Edit case details"
      editing
      finish="Save"
      finishing="Saving..."
      busy={busy}
      error={error}
      onFinish={save}
      onClose={onClose}
      figure="pulse"
      data-testid="injury-form"
      steps={[
        { name: "Stage", title: "Where does the case stand?", body: <Choices label="Stage" value={stage} onChange={setStage} options={INJURY_STAGES.map((s) => ({ value: s, label: STAGE_LABEL[s] }))} /> },
        { name: "Incident", title: "What happened?", check: () => badDate(text.incident_date, "The date of loss"), body: <IncidentFields value={text} onChange={setText} /> },
        { name: "Insurance", title: "Who is the insurance company?", hint: "The demand letter uses these details.", body: <InsuranceFields value={text} onChange={setText} /> },
        { name: "Deadline", title: "When is the last day to file suit?", hint: DEADLINE_HINT, check: () => badDate(text.sol_date, "The limitations date"), body: <DeadlineField value={text} onChange={setText} /> },
        ...(needsVault ? [{ name: "Records", title: "Which Vault holds the medical records?", body: <Choices label="Records Vault" value={vaultId} onChange={setVaultId} options={[{ value: "", label: "None for now" }, ...vaults.map((v) => ({ value: v.id, label: v.name }))]} /> }] : []),
      ]}
    />
  );
}

/** The injury case on a matter page: its details, how long is left to file suit, and what the records say. */
export function InjuryCaseCard({ injury, canEdit, solDaysLeft, records, requestStart, vaults, note, letter }: InjuryView & { vaults: VaultOption[]; note: string; letter: { approved: number; total: number } | null }) {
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
      {records && <InjuryRecords matterId={injury.matter_id} records={records} requestStart={requestStart} canEdit={canEdit} note={note} />}
      {editing && <EditCase injury={injury} vaults={vaults} onClose={() => setEditing(false)} />}
    </div>
  );
}
