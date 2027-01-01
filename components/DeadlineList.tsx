"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { FileSignature, Gavel, HeartPulse, Mail, type LucideIcon } from "lucide-react";
import { deadlineGroups, deadlineTone, whenText, type DeadlineKind } from "@/lib/deadline-groups";
import type { FigureName } from "@/lib/hairline/figures";
import type { MatterDeadline } from "@/lib/matter-deadlines";
import type { RequestDeadline } from "@/lib/request-alerts";
import { daysLeft } from "@/lib/typed-day";
import { DateActions, niceDate, type DateRow } from "./ContractTracking";
import { EmptyState } from "./EmptyState";
import type { InboxRow } from "./InboxTriage";
import { useToday } from "./useToday";

type Line = { id: string; kind: DeadlineKind; due_on: string; days_left: number; done: boolean; title: string; href: string; from: string; matter: string | null; note?: string; tools?: React.ReactNode };
type Source = { label: string; icon: LucideIcon; figure: FigureName; none: string; how: string; go: { href: string; label: string } };

const SOURCES: Record<DeadlineKind, Source> = {
  court: { label: "Filing deadlines", icon: Gavel, figure: "scales", none: "No filing deadlines", how: "Enter the last day to file suit in an injury case's details, and it shows up here.", go: { href: "/matters", label: "Go to Matters" } },
  records: { label: "Records requests", icon: HeartPulse, figure: "stamp", none: "No records requests are waiting", how: "Requests you send to providers show up here until the records arrive.", go: { href: "/matters", label: "Go to Matters" } },
  contract: { label: "Contracts", icon: FileSignature, figure: "nda", none: "No contract dates yet", how: "Open a Vault of signed contracts and choose Track signed contracts from its menu.", go: { href: "/vault", label: "Go to Vaults" } },
  email: { label: "Email", icon: Mail, figure: "mail", none: "No deadlines from your email", how: "Whitlock finds them when it reads your Microsoft 365 email.", go: { href: "/inbox", label: "Open inbox" } },
};
const KINDS = Object.keys(SOURCES) as DeadlineKind[];

const owing = (n: number) => (n === 1 ? "One provider still owes records" : `${n} providers still owe records`);

function toLines(p: Props, today: string): Line[] {
  return [
    ...p.cases.map((c): Line => ({ id: `c${c.matter_id}`, kind: "court", due_on: c.due_on, days_left: daysLeft(c.due_on, today), done: c.done, title: "Last day to file suit", href: `/matters/${c.matter_id}`, from: c.matter, matter: null, note: c.done ? "Suit filed" : undefined })),
    ...p.requests.map((r): Line => ({ id: `r${r.matter_id}${r.due_on}`, kind: "records", due_on: r.due_on, days_left: daysLeft(r.due_on, today), done: false, title: owing(r.requests), href: `/matters/${r.matter_id}?tab=requests`, from: r.matter, matter: null })),
    ...p.dates.map((d): Line => ({ id: d.id, kind: "contract", due_on: d.due_on ?? "", days_left: daysLeft(d.due_on ?? "", today), done: d.done, title: d.label, href: `/vault/${d.vault_id}/terms#${d.id}`, from: d.filename, matter: d.matter, note: d.snoozed_until && !d.done ? `Snoozed to ${niceDate(d.snoozed_until)}` : undefined, tools: <DateActions d={d} /> })),
    ...p.emails.map((e): Line => ({ id: e.id, kind: "email", due_on: e.due_on ?? "", days_left: daysLeft(e.due_on ?? "", today), done: e.done, title: e.action, href: "/inbox", from: e.sender, matter: e.matter })),
  ];
}

type Props = { cases: MatterDeadline[]; requests: RequestDeadline[]; dates: DateRow[]; emails: InboxRow[] };

/** Every date that is coming up, from every source, in one list. */
export function DeadlineList(props: Props) {
  const [only, setOnly] = useState<DeadlineKind | null>(null);
  const lines = toLines(props, useToday());
  const shown = only ? lines.filter((l) => l.kind === only) : lines;
  const source = only && SOURCES[only];
  return (
    <div data-testid="deadlines">
      <div className="chip-row" role="group" aria-label="Show">
        <button type="button" className={`pick-chip ${only ? "" : "on"}`} aria-pressed={!only} onClick={() => setOnly(null)}>
          All <span className="n">{lines.length}</span>
        </button>
        {KINDS.map((k) => {
          const { icon: Icon, label } = SOURCES[k];
          return (
            <button type="button" key={k} className={`pick-chip ${only === k ? "on" : ""}`} aria-pressed={only === k} onClick={() => setOnly(only === k ? null : k)} data-testid={`deadlines-${k}`}>
              <Icon size={14} aria-hidden /> {label} <span className="n">{lines.filter((l) => l.kind === k).length}</span>
            </button>
          );
        })}
      </div>
      {source && !shown.length && (
        <EmptyState
          figure={source.figure}
          title={source.none}
          action={
            <Link className="btn secondary" href={source.go.href}>
              {source.go.label}
            </Link>
          }
        >
          {source.how}
        </EmptyState>
      )}
      {shown.length > 0 && (
        <table className="dtable dates-table deadlines" data-testid="dates-list">
          <tbody>
            {deadlineGroups(shown).map((g) => (
              <Fragment key={g.label}>
                <tr className="day-row">
                  <th colSpan={3} scope="colgroup">
                    {g.label}
                  </th>
                </tr>
                {g.items.map((l) => (
                  <DeadlineRow key={`${l.kind}${l.id}`} l={l} />
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function DeadlineRow({ l }: { l: Line }) {
  const { icon: Icon, label } = SOURCES[l.kind];
  return (
    <tr className={l.done ? "done" : ""} data-testid={`deadline-${l.kind}`}>
      <td className="date-cell">
        <div>{niceDate(l.due_on)}</div>
        <span className={`pill ${deadlineTone(l)}`}>{l.done ? "Done" : whenText(l.days_left)}</span>
      </td>
      <td>
        <div className="deadline-what">
          <Icon size={16} aria-label={label} />
          <span>
            {l.title}
            <span className="small muted">
              <Link href={l.href}>{l.from}</Link>
              {[l.matter, l.note].filter(Boolean).map((t) => ` · ${t}`)}
            </span>
          </span>
        </div>
      </td>
      <td className="row-icons">{l.tools}</td>
    </tr>
  );
}
