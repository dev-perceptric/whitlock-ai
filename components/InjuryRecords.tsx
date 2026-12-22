"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client";
import type { InjuryRecords as Records } from "@/lib/injury";
import { dollarsAndCents } from "@/lib/money";
import { CheckThis, factDate, KIND_LABEL, ReadFactsButton, SourceLink, type FactRow } from "./Facts";
import { useAction } from "./Matters";
import { MissingRecords } from "./MissingRecords";
import { Refresher } from "./Refresher";

const TABS = ["chronology", "specials", "gaps", "missing"] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = { chronology: "Chronology", specials: "Specials", gaps: "Gaps in care", missing: "What's missing" };

const day = (iso: string | null) => (iso ? factDate({ happened_on: iso, date_text: "" }) : "Undated");
const money = (f: FactRow) => dollarsAndCents(Number(f.amount ?? 0));

function Chronology({ records }: { records: Records }) {
  const facts: FactRow[] = records.chronology;
  if (!facts.length) return <div className="muted small">Nothing yet. Add the medical records to the Vault, then read them.</div>;
  return (
    <>
      <div className="injury-scroll">
        <table className="dtable facts" data-testid="injury-chronology">
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>What the record says</th>
              <th>Provider</th>
              <th className="num">Billed</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {facts.map((f) => (
              <tr key={f.id}>
                <td className="nowrap">{factDate(f)}</td>
                <td>{KIND_LABEL[f.kind]}</td>
                <td>
                  {f.description}
                  <CheckThis f={f} />
                </td>
                <td className="small">{f.provider}</td>
                <td className="num">{f.amount && money(f)}</td>
                <td className="small">
                  <SourceLink vaultId={records.vaultId} f={f} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Link href={`/vault/${records.vaultId}/facts`} className="small">
        {records.count > facts.length ? `See all ${records.count} facts, or edit them` : "Edit these facts"}
      </Link>
    </>
  );
}

/** One group of bills that may be the same charge, with a choice for each. */
function Duplicate({ group, records, canEdit }: { group: FactRow[]; records: Records; canEdit: boolean }) {
  const { busy, error, run } = useAction();
  const patch = (id: string, body: Record<string, unknown>) => api(`/api/facts/${id}`, { method: "PATCH", body });
  const keepAll = () => run(async () => group.reduce<Promise<void>>(async (prev, f) => (await prev, void (await patch(f.id, { duplicate_ok: true }))), Promise.resolve()));
  return (
    <div className="alert warn injury-dup" data-testid="injury-duplicate">
      <b>Possible duplicate:</b> {money(group[0])} from {group[0].provider || "a provider with no name"} is listed {group.length} times. All of them count toward the total for now.
      {group.map((f) => (
        <div className="row" key={f.id}>
          <span className="grow small">
            {factDate(f)} · {f.description} · <SourceLink vaultId={records.vaultId} f={f} />
          </span>
          {canEdit && (
            <button type="button" className="btn secondary sm" disabled={busy} onClick={() => run(async () => void (await patch(f.id, { counted: false })))}>
              Leave out
            </button>
          )}
        </div>
      ))}
      {canEdit && (
        <button type="button" className="btn ghost sm" disabled={busy} onClick={keepAll} data-testid="injury-keep">
          They&apos;re separate charges, keep {group.length === 2 ? "both" : "them all"}
        </button>
      )}
      {error && <div className="error-text small">{error}</div>}
    </div>
  );
}

function LeftOut({ f, records, canEdit }: { f: FactRow; records: Records; canEdit: boolean }) {
  const { busy, error, run } = useAction();
  return (
    <div className="row small">
      <span className="grow">
        {money(f)} · {factDate(f)} · {f.provider} · <SourceLink vaultId={records.vaultId} f={f} />
      </span>
      {canEdit && (
        <button type="button" className="btn ghost sm" disabled={busy} onClick={() => run(async () => void (await api(`/api/facts/${f.id}`, { method: "PATCH", body: { counted: true } })))}>
          Count it
        </button>
      )}
      {error && <span className="error-text">{error}</span>}
    </div>
  );
}

function Specials({ records, canEdit }: { records: Records; canEdit: boolean }) {
  const leftOut: FactRow[] = records.leftOut;
  if (!records.specials.length && !leftOut.length) return <div className="muted small">No bills found yet.</div>;
  return (
    <>
      {records.duplicates.map((group) => (
        <Duplicate key={group.map((f) => f.id).join()} group={group} records={records} canEdit={canEdit} />
      ))}
      <div className="injury-scroll">
        <table className="dtable" data-testid="injury-specials">
          <thead>
            <tr>
              <th>Provider</th>
              <th className="num">Bills</th>
              <th>Dates</th>
              <th className="num">Billed</th>
            </tr>
          </thead>
          <tbody>
            {records.specials.map((s) => (
              <tr key={s.provider}>
                <td>{s.provider}</td>
                <td className="num">{s.count}</td>
                <td className="small">{s.first === s.last ? day(s.first) : `${day(s.first)} to ${day(s.last)}`}</td>
                <td className="num">{dollarsAndCents(s.total)}</td>
              </tr>
            ))}
            <tr>
              <td>
                <b>Total billed</b>
              </td>
              <td />
              <td />
              <td className="num">
                <b data-testid="injury-total">{dollarsAndCents(records.total)}</b>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {leftOut.length > 0 && (
        <div className="injury-left-out">
          <b className="small">Left out of the total</b>
          {leftOut.map((f) => (
            <LeftOut key={f.id} f={f} records={records} canEdit={canEdit} />
          ))}
        </div>
      )}
    </>
  );
}

function Gaps({ records }: { records: Records }) {
  if (!records.gaps.length) return <div className="muted small">No gaps longer than 30 days between visits.</div>;
  return (
    <>
      <p className="small muted">Adjusters often use a gap to argue the injury had healed, so it helps to have a reason ready for each one.</p>
      <ul className="injury-gaps" data-testid="injury-gaps">
        {records.gaps.map((g) => (
          <li key={g.from}>
            <b>{g.days} days</b> with no visit, from {day(g.from)} to {day(g.to)}
          </li>
        ))}
      </ul>
    </>
  );
}

/** What the medical records say: the chronology, the bills, the gaps in care and what is missing. */
export function InjuryRecords({ matterId, records, canEdit, note }: { matterId: string; records: Records; canEdit: boolean; note: string }) {
  const [tab, setTab] = useState<Tab>("chronology");
  const counts: Record<Tab, number> = { chronology: records.count, specials: records.specials.length, gaps: records.gaps.length, missing: records.missing.length };
  return (
    <div className="injury-records">
      {records.running && <Refresher />}
      <div className="row injury-read">
        <span className="grow small muted">
          {records.running ? "Reading the records. This page updates on its own." : note}
          {records.toCheck > 0 && !records.running && (
            <Link href={`/vault/${records.vaultId}/facts`} data-testid="injury-to-check">
              {" "}
              {records.toCheck} {records.toCheck === 1 ? "fact needs" : "facts need"} a check.
            </Link>
          )}
        </span>
        {canEdit && (records.unread > 0 || records.running) && (
          <ReadFactsButton vaultId={records.vaultId} running={records.running} label={`Read ${records.unread} new ${records.unread === 1 ? "file" : "files"}`} />
        )}
      </div>
      {records.error && <div className="alert error">The last read had a problem. {records.error}</div>}
      <div className="tabs">
        {TABS.map((t) => (
          <button type="button" key={t} className={tab === t ? "on" : ""} aria-pressed={tab === t} onClick={() => setTab(t)} data-testid={`injury-tab-${t}`}>
            {TAB_LABEL[t]} {counts[t] > 0 && <span className="muted">{counts[t]}</span>}
          </button>
        ))}
      </div>
      {tab === "chronology" && <Chronology records={records} />}
      {tab === "specials" && <Specials records={records} canEdit={canEdit} />}
      {tab === "gaps" && <Gaps records={records} />}
      {tab === "missing" && <MissingRecords matterId={matterId} records={records} canEdit={canEdit} />}
    </div>
  );
}
