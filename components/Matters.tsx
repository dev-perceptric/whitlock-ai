"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Briefcase, Lock, LockOpen, Plus, ShieldAlert, ShieldOff } from "lucide-react";
import { api } from "@/lib/client";
import { confirmBox, noticeBox } from "./Confirm";
import { MatterSelect } from "./MatterSelect";
import { PeoplePicker, TEAM_ROLES } from "./PeoplePicker";
import { Select } from "./Select";
import { Wizard } from "./Wizard";

type Person = { id: string; name: string; email: string };
type TeamMember = { user_id: string; name: string; email: string; role: "lead" | "member" };
type WallEntry = { user_id: string; name: string; email: string; reason: string };

/** Shared busy/error handling for a button or form that calls the API. */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<void>, refresh = true) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      if (refresh) router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, router };
}

/** Opens the new matter wizard. */
export function NewMatter() {
  return (
    <Link className="btn" href="/matters/new">
      <Plus size={16} /> New matter
    </Link>
  );
}

export function MatterStatusButton({ matterId, status }: { matterId: string; status: "open" | "closed" }) {
  const { busy, error, run } = useAction();
  const next = status === "open" ? "closed" : "open";
  const toggle = async () => {
    if (next === "closed" && !(await confirmBox("Close this matter? Its Vaults become read-only until it is reopened.", "Close matter"))) return;
    run(async () => {
      await api(`/api/matters/${matterId}`, { method: "PATCH", body: { status: next } });
    });
  };
  return (
    <>
      <button className="btn secondary" onClick={toggle} disabled={busy} aria-busy={busy}>
        {status === "open" ? <Lock size={15} /> : <LockOpen size={15} />} {status === "open" ? "Close matter" : "Reopen matter"}
      </button>
      {error && <span className="small error-text">{error}</span>}
    </>
  );
}

export function TeamEditor({ matterId, team, people, canEdit }: { matterId: string; team: TeamMember[]; people: Person[]; canEdit: boolean }) {
  const [members, setMembers] = useState(team);
  const { busy, error, run } = useAction();
  const key = (list: TeamMember[]) => list.map((m) => `${m.user_id}:${m.role}`).sort().join();
  const changed = key(members) !== key(team);
  const save = () =>
    run(async () => {
      await api(`/api/matters/${matterId}/team`, { method: "PUT", body: { members: members.map((m) => ({ userId: m.user_id, role: m.role })) } });
    });
  return (
    <div data-testid="team">
      {error && <div className="alert error">{error}</div>}
      <PeoplePicker members={members} people={people} roles={TEAM_ROLES} firstRole="member" addLabel="Add to team" roleLabel="Role" canEdit={canEdit} onChange={setMembers} />
      {canEdit && changed && (
        <div className="form-actions">
          <button className="btn" onClick={save} disabled={busy}>
            {busy ? "Saving..." : "Save team"}
          </button>
        </div>
      )}
    </div>
  );
}

export function WallEditor({ matterId, walls, people }: { matterId: string; walls: WallEntry[]; people: Person[] }) {
  const [pick, setPick] = useState("");
  const [reason, setReason] = useState("");
  const { busy, error, run } = useAction();
  const addable = people.filter((p) => !walls.some((w) => w.user_id === p.id));
  const add = () =>
    run(async () => {
      await api(`/api/matters/${matterId}/walls`, { body: { userId: pick, reason } });
      setPick("");
      setReason("");
    });
  const remove = async (w: WallEntry) => {
    if (!(await confirmBox(`Take ${w.name} out from behind the wall? They will be able to see this matter's firm-wide Vaults again.`, "Remove from wall"))) return;
    run(async () => {
      await api(`/api/matters/${matterId}/walls?userId=${w.user_id}`, { method: "DELETE" });
    });
  };
  return (
    <div data-testid="walls">
      {error && <div className="alert error">{error}</div>}
      {!walls.length && <div className="muted small">No one is behind this wall.</div>}
      {walls.map((w) => (
        <div className="share-row" key={w.user_id}>
          <ShieldOff size={15} style={{ color: "var(--red)" }} />
          <span className="share-who">
            <b>{w.name}</b>
            <span className="muted small">{w.reason || w.email}</span>
          </span>
          <button className="btn secondary" onClick={() => remove(w)} disabled={busy}>
            Remove
          </button>
        </div>
      ))}
      <div className="row matter-add">
        <Select value={pick} onChange={setPick} aria-label="Wall off" className="grow" placeholder="Wall off someone..." options={addable.map((p) => ({ value: p.id, label: `${p.name} (${p.email})` }))} />
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (e.g. conflict: worked for the other side)" aria-label="Wall reason" maxLength={300} className="grow-2" />
        <button className="btn" onClick={add} disabled={busy || !pick}>
          Add to wall
        </button>
      </div>
    </div>
  );
}

/** File a Vault under a matter, or take it out. */
export function FileUnderMatter({ vaultId, matter }: { vaultId: string; matter: { id: string; name: string } | null }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(matter?.id ?? "");
  const { busy, error, run } = useAction();
  const save = () =>
    void run(async () => {
      const r = await api<{ unshared: number }>(`/api/vaults/${vaultId}/matter`, { method: "PUT", body: { matterId: value || null } });
      setOpen(false);
      if (r.unshared) await noticeBox(`${r.unshared} shared ${r.unshared === 1 ? "item was" : "items were"} taken out of the old matter's Spaces, so its guests can't see them anymore.`);
    });
  return (
    <>
      <button className="btn secondary" onClick={() => setOpen(true)}>
        <Briefcase size={15} /> {matter ? "Change matter" : "File under matter"}
      </button>
      {open && (
        <Wizard
          title="File under matter"
          finish="Save"
          finishing="Saving..."
          busy={busy}
          error={error}
          onFinish={save}
          onClose={() => setOpen(false)}
          steps={[
            {
              name: "Matter",
              title: "Which matter is this Vault for?",
              hint: "Threads about this Vault move with it, and anything shared from it in the old matter's Spaces is taken out. A matter's ethical wall applies to everything filed under it.",
              body: <MatterSelect id="vault-move-matter" value={value} onChange={setValue} />,
            },
          ]}
        />
      )}
    </>
  );
}

/** Admin switch for legal hold on a matter. */
export function HoldButton({ matterId, hold }: { matterId: string; hold: boolean }) {
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const set = (on: boolean) =>
    run(async () => {
      await api(`/api/matters/${matterId}/hold`, { method: "PUT", body: { on, reason: on ? reason : undefined } });
      setOpen(false);
    });
  const click = async () => {
    if (!hold) setOpen(true);
    else if (await confirmBox("Lift the legal hold? Files and threads in this matter can be deleted again.", "Lift hold")) await set(false);
  };
  return (
    <>
      <button className="btn secondary" onClick={click} disabled={busy} aria-busy={busy} data-testid="hold-button">
        <ShieldAlert size={15} /> {hold ? "Lift legal hold" : "Legal hold"}
      </button>
      {error && !open && <span className="small error-text">{error}</span>}
      {open && (
        <Wizard
          title="Legal hold"
          finish="Start legal hold"
          finishing="Saving..."
          busy={busy}
          error={error}
          onFinish={() => void set(true)}
          onClose={() => setOpen(false)}
          steps={[
            {
              name: "Reason",
              title: "Why is this matter on hold?",
              hint: "While the hold is on, nothing in the matter can be deleted, by people or by retention rules.",
              body: (
                <div className="field">
                  <label htmlFor="hold-reason">
                    Reason <span className="muted">(optional)</span>
                  </label>
                  <input id="hold-reason" type="text" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="e.g. the case or request behind it" autoComplete="off" />
                </div>
              ),
            },
          ]}
        />
      )}
    </>
  );
}
