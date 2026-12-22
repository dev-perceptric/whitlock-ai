"use client";

import { X } from "lucide-react";
import { Select } from "./Select";

export type Person = { id: string; name: string; email: string };
export type Picked<R extends string> = { user_id: string; name: string; email: string; role: R };

export const TEAM_ROLES: { value: "lead" | "member"; label: string }[] = [
  { value: "lead", label: "Lead" },
  { value: "member", label: "Member" },
];

/** A list of people with a role each, and a dropdown that adds more from the firm. */
export function PeoplePicker<R extends string>({ members, people, roles, firstRole, addLabel, roleLabel, canEdit = true, onChange }: { members: Picked<R>[]; people: Person[]; roles: { value: R; label: string }[]; firstRole: R; addLabel: string; roleLabel: string; canEdit?: boolean; onChange: (members: Picked<R>[]) => void }) {
  const addable = people.filter((p) => !members.some((m) => m.user_id === p.id));
  const add = (id: string) => {
    const p = people.find((x) => x.id === id);
    if (p) onChange([...members, { user_id: p.id, name: p.name, email: p.email, role: firstRole }]);
  };
  return (
    <>
      {members.map((m) => (
        <div className="share-row" key={m.user_id}>
          <span className="share-who">
            <b>{m.name}</b>
            <span className="muted small">{m.email}</span>
          </span>
          {canEdit ? (
            <>
              <Select value={m.role} aria-label={`${roleLabel} for ${m.name}`} onChange={(role) => onChange(members.map((x) => (x.user_id === m.user_id ? { ...x, role } : x)))} options={roles} />
              <button type="button" className="icon-btn" aria-label={`Remove ${m.name}`} onClick={() => onChange(members.filter((x) => x.user_id !== m.user_id))}>
                <X size={15} />
              </button>
            </>
          ) : (
            <span className="pill">{roles.find((r) => r.value === m.role)?.label}</span>
          )}
        </div>
      ))}
      {canEdit && (
        <div className="share-add">
          <Select value={null} disabled={!addable.length} placeholder={addable.length ? "Add someone from the firm..." : "Everyone in the firm is here"} aria-label={addLabel} onChange={add} options={addable.map((p) => ({ value: p.id, label: p.name, hint: p.email }))} />
        </div>
      )}
    </>
  );
}
