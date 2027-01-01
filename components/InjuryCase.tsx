"use client";

import Link from "next/link";
import { useState } from "react";
import { Archive, CalendarX2, Check, CircleDollarSign, Hash, HeartPulse, Hourglass, MapPin, Pencil, PenLine, Plus, RotateCcw, Umbrella, type LucideIcon } from "lucide-react";
import { api } from "@/lib/client";
import { INJURY_STAGES, STAGE_LABEL } from "@/lib/injury-stages";
import { dollarsAndCents } from "@/lib/money";
import { daysLeft } from "@/lib/typed-day";
import type { InjuryCase as Case, InjuryView } from "@/lib/injury";
import { InjuryRecords } from "./InjuryRecords";
import { Choices } from "./Choices";
import { badDate, DEADLINE_HINT, DeadlineField, IncidentFields, InsuranceFields, type InjuryText } from "./InjuryFields";
import { useAction } from "./Matters";
import { useToday } from "./useToday";
import { Wizard } from "./Wizard";

type VaultOption = { id: string; name: string };

const SOL_RED_DAYS = 90;
const SOL_AMBER_DAYS = 180;
const daysText = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
const LONG_DATE: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" };

/** "state, insurance company and policy limit" */
const andList = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

const niceDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", LONG_DATE) : "");

function solTone(days: number): string {
  if (days < SOL_RED_DAYS) return "red";
  return days < SOL_AMBER_DAYS ? "amber" : "green";
}

/** How long is left before the limitations date. */
export function SolBadge({ date }: { date: string }) {
  const days = daysLeft(date, useToday());
  const text = days < 0 ? "Passed" : `${daysText(days)} left`;
  return (
    <span className={`pill ${solTone(days)}`} data-testid="sol-badge">
      {text}
    </span>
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
  const [opened] = useState({ stage, ...text });
  const [revision] = useState(injury.revision);
  const save = () =>
    void run(async () => {
      const changed = Object.entries({ stage, ...text }).filter(([k, v]) => v !== opened[k as keyof typeof opened]);
      const body = { ...Object.fromEntries(changed), ...(vaultId ? { vault_id: vaultId } : {}) };
      if (Object.keys(body).length) await api(`/api/matters/${injury.matter_id}/injury`, { method: "PATCH", body: { ...body, revision } });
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
export function InjuryCaseCard({ injury, canEdit, records, requestStart, vaults, note, letter }: InjuryView & { vaults: VaultOption[]; note: string; letter: { approved: number; total: number } | null }) {
  const [editing, setEditing] = useState(false);
  const { busy, error, run } = useAction();
  const setFiled = (sol_done: boolean) => run(async () => void (await api(`/api/matters/${injury.matter_id}/injury`, { method: "PATCH", body: { sol_done } })));
  const details: { label: string; icon: LucideIcon; value: React.ReactNode }[] = [
    { label: "Date of loss", icon: CalendarX2, value: niceDate(injury.incident_date) },
    { label: "State", icon: MapPin, value: injury.state },
    { label: "Insurance company", icon: Umbrella, value: injury.insurer },
    { label: "Claim number", icon: Hash, value: injury.claim_number },
    { label: "Policy limit", icon: CircleDollarSign, value: injury.policy_limit ? dollarsAndCents(Number(injury.policy_limit)) : "" },
    {
      label: "Last day to file suit",
      icon: Hourglass,
      value: injury.sol_date && (
        <>
          {niceDate(injury.sol_date)} {injury.sol_done ? <span className="pill green">Suit filed</span> : injury.sol_date && <SolBadge date={injury.sol_date} />}
          {canEdit && (
            <button type="button" className="icon-btn" disabled={busy} aria-label={injury.sol_done ? "Suit not filed yet" : "Mark suit filed"} title={injury.sol_done ? "Suit not filed yet" : "Mark suit filed"} onClick={() => setFiled(!injury.sol_done)} data-testid="injury-filed">
              {injury.sol_done ? <RotateCcw size={15} /> : <Check size={15} />}
            </button>
          )}
        </>
      ),
    },
  ];
  const known = details.filter((d) => d.value);
  const unset = details.filter((d) => !d.value).map((d) => d.label.toLowerCase());
  return (
    <div className="card" data-testid="injury-case">
      <div className="card-head wrap">
        <h2>
          <HeartPulse size={19} /> Injury case <span className="pill">{STAGE_LABEL[injury.stage]}</span>
        </h2>
        <div className="row">
          {injury.vault_id && (
            <Link href={`/vault/${injury.vault_id}`} className="btn secondary sm">
              <Archive size={14} /> Records Vault
            </Link>
          )}
          {(canEdit || letter) && (
            <Link href={`/matters/${injury.matter_id}/demand`} className="btn secondary sm" data-testid="injury-letter" title={letter ? `${letter.approved} of ${letter.total} sections approved` : undefined}>
              <PenLine size={14} /> {letter ? "Demand letter" : "Start the demand letter"}
              {letter && (
                <span className="muted" data-testid="injury-letter-progress">
                  {letter.approved}/{letter.total}
                </span>
              )}
            </Link>
          )}
          {canEdit && (
            <button type="button" className="icon-btn" aria-label="Edit case details" title="Edit case details" onClick={() => setEditing(true)} data-testid="injury-edit">
              <Pencil size={15} />
            </button>
          )}
        </div>
      </div>
      {error && <div className="alert error">{error}</div>}
      {injury.incident && <p className="injury-incident">{injury.incident}</p>}
      <dl className="injury-details">
        {known.map((d) => (
          <div key={d.label}>
            <dt>
              <d.icon size={14} aria-hidden /> {d.label}
            </dt>
            <dd>{d.value}</dd>
          </div>
        ))}
      </dl>
      {canEdit && unset.length > 0 && (
        <button type="button" className="btn ghost sm injury-add" onClick={() => setEditing(true)} data-testid="injury-unset">
          <Plus size={14} /> Add {andList(unset)}
        </button>
      )}
      {!injury.vault_id && <div className="muted small">No records Vault yet. {canEdit && "Pick one in Edit, so Whitlock can read the records."}</div>}
      {records && <InjuryRecords matterId={injury.matter_id} records={records} requestStart={requestStart} canEdit={canEdit} note={note} />}
      {editing && <EditCase injury={injury} vaults={vaults} onClose={() => setEditing(false)} />}
    </div>
  );
}
