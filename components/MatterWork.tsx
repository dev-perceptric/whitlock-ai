"use client";

import Link from "next/link";
import { useState } from "react";
import { Archive, Building2, FileText, Lock, MessageSquare, Table2, UserRound, UsersRound, Workflow } from "lucide-react";

const KINDS = {
  vault: { label: "Vaults", icon: Archive },
  space: { label: "Spaces", icon: UsersRound },
  table: { label: "Review tables", icon: Table2 },
  thread: { label: "Threads", icon: MessageSquare },
  run: { label: "Workflow runs", icon: Workflow },
};
type WorkKind = keyof typeof KINDS;
const ORDER = Object.keys(KINDS) as WorkKind[];
const DETAIL_ICON = { files: FileText, guests: UserRound, vault: Archive, team: UsersRound, firm: Building2, private: Lock };

export type WorkDetail = { icon?: keyof typeof DETAIL_ICON; label: string; text: string };
export type WorkItem = { kind: WorkKind; id: string; href: string; name: string; details: WorkDetail[] };

/** Everything filed under a matter in one list, with a filter for each kind of work it holds. */
export function MatterWork({ items }: { items: WorkItem[] }) {
  const [only, setOnly] = useState<WorkKind | "">("");
  const kinds = ORDER.filter((k) => items.some((i) => i.kind === k));
  // A kind can empty out while its filter is on; then the whole list shows again.
  const shown = only && kinds.includes(only) ? items.filter((i) => i.kind === only) : items;
  const filters = [{ kind: "" as const, label: "All", n: items.length }, ...kinds.map((k) => ({ kind: k, label: KINDS[k].label, n: items.filter((i) => i.kind === k).length }))];
  return (
    <div data-testid="matter-work">
      {kinds.length > 1 && (
        <div className="chip-row" role="group" aria-label="Show">
          {filters.map((f) => {
            const Icon = f.kind ? KINDS[f.kind].icon : null;
            return (
              <button type="button" key={f.kind} className={`pick-chip ${only === f.kind ? "on" : ""}`} aria-pressed={only === f.kind} onClick={() => setOnly(f.kind)}>
                {Icon && <Icon size={14} />} {f.label} <span className="n">{f.n}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="work-list">
        {shown.map((i) => {
          const Icon = KINDS[i.kind].icon;
          return (
            <Link key={`${i.kind}-${i.id}`} href={i.href} className="work-line" data-testid={`work-${i.kind}`}>
              <Icon size={16} aria-label={KINDS[i.kind].label} />
              <span className="ellipsis">{i.name}</span>
              <span className="meta">
                {i.details.map((d) => {
                  const Detail = d.icon && DETAIL_ICON[d.icon];
                  return (
                    <span key={d.label} className="meta-item" title={d.label}>
                      {Detail && <Detail size={14} aria-hidden />}
                      <span className="sr-only">{d.label}: </span>
                      {d.text}
                    </span>
                  );
                })}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
