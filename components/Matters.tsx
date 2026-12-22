"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Briefcase, Lock, LockOpen, Plus, ShieldAlert, ShieldOff, X } from "lucide-react";
import { api } from "@/lib/client";
import { Modal } from "./Modal";
import { MatterSelect } from "./MatterSelect";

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

export function NewMatter() {
  const [open, setOpen] = useState(false);
  const { busy, error, run, router } = useAction();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget).entries());
    run(async () => {
      const r = await api<{ id: string }>("/api/matters", { body });
      router.push(`/matters/${r.id}`);
    }, false);
  };
  return (
    <>
      <button className="btn" onClick={() => setOpen(true)}>
        <Plus size={16} /> New matter
      </button>
      {open && (
        <Modal title="New matter" onClose={() => setOpen(false)}>
          <form onSubmit={submit}>
            {error && <div className="alert error">{error}</div>}
            <div className="field">
              <label htmlFor="matter-name">Name</label>
              <input id="matter-name" name="name" required maxLength={160} placeholder="e.g. Acme / Beta merger" autoFocus autoComplete="off" />
            </div>
            <div className="row">
              <div className="field" style={{ flex: 1 }}>
                <label htmlFor="matter-number">Matter number</label>
                <input id="matter-number" name="number" maxLength={40} placeholder="e.g. 2026-0142" autoComplete="off" />
              </div>
              <div className="field" style={{ flex: 1 }}>
                <label htmlFor="matter-client">Client</label>
                <input id="matter-client" name="client" maxLength={160} placeholder="e.g. Acme Corp" autoComplete="off" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="matter-kind">Type</label>
              <select id="matter-kind" name="kind" defaultValue="">
                <option value="">General</option>
                <option value="injury">Personal injury (medical records and a demand letter)</option>
              </select>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className="btn" type="submit" disabled={busy}>
                {busy ? "Opening..." : "Open matter"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export function MatterStatusButton({ matterId, status }: { matterId: string; status: "open" | "closed" }) {
  const { busy, error, run } = useAction();
  const next = status === "open" ? "closed" : "open";
  const toggle = () => {
    if (next === "closed" && !window.confirm("Close this matter? Its Vaults become read-only until it is reopened.")) return;
    run(async () => {
      await api(`/api/matters/${matterId}`, { method: "PATCH", body: { status: next } });
    });
  };
  return (
    <>
      <button className="btn secondary" onClick={toggle} disabled={busy}>
        {status === "open" ? <Lock size={15} /> : <LockOpen size={15} />} {status === "open" ? "Close matter" : "Reopen matter"}
      </button>
      {error && <span className="small error-text">{error}</span>}
    </>
  );
}

export function TeamEditor({ matterId, team, people, canEdit }: { matterId: string; team: TeamMember[]; people: Person[]; canEdit: boolean }) {
  const [members, setMembers] = useState(team);
  const [pick, setPick] = useState("");
  const { busy, error, run } = useAction();
  const changed = JSON.stringify(members) !== JSON.stringify(team);
  const addable = people.filter((p) => !members.some((m) => m.user_id === p.id));
  const add = () => {
    const p = people.find((x) => x.id === pick);
    if (!p) return;
    setMembers((m) => [...m, { user_id: p.id, name: p.name, email: p.email, role: "member" }]);
    setPick("");
  };
  const save = () =>
    run(async () => {
      await api(`/api/matters/${matterId}/team`, { method: "PUT", body: { members: members.map((m) => ({ userId: m.user_id, role: m.role })) } });
    });
  return (
    <div data-testid="team">
      {error && <div className="alert error">{error}</div>}
      {members.map((m) => (
        <div className="share-row" key={m.user_id}>
          <span className="share-who">
            <b>{m.name}</b>
            <span className="muted small">{m.email}</span>
          </span>
          {canEdit ? (
            <>
              <select
                value={m.role}
                aria-label={`Role for ${m.name}`}
                onChange={(e) => setMembers((all) => all.map((x) => (x.user_id === m.user_id ? { ...x, role: e.target.value as TeamMember["role"] } : x)))}
              >
                <option value="lead">Lead</option>
                <option value="member">Member</option>
              </select>
              <button className="icon-btn" aria-label={`Remove ${m.name}`} onClick={() => setMembers((all) => all.filter((x) => x.user_id !== m.user_id))}>
                <X size={14} />
              </button>
            </>
          ) : (
            <span className="pill">{m.role === "lead" ? "Lead" : "Member"}</span>
          )}
        </div>
      ))}
      {canEdit && (
        <div className="row matter-add">
          <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Add to team" style={{ flex: 1 }}>
            <option value="">Add someone from the firm...</option>
            {addable.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.email})
              </option>
            ))}
          </select>
          <button className="btn secondary" onClick={add} disabled={!pick}>
            Add
          </button>
          <button className="btn" onClick={save} disabled={busy || !changed}>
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
  const remove = (w: WallEntry) => {
    if (!window.confirm(`Take ${w.name} out from behind the wall? They will be able to see this matter's firm-wide Vaults again.`)) return;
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
        <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Wall off" style={{ flex: 1 }}>
          <option value="">Wall off someone...</option>
          {addable.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.email})
            </option>
          ))}
        </select>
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
    run(async () => {
      await api(`/api/vaults/${vaultId}/matter`, { method: "PUT", body: { matterId: value || null } });
      setOpen(false);
    });
  return (
    <>
      <button className="btn secondary" onClick={() => setOpen(true)}>
        <Briefcase size={15} /> {matter ? "Change matter" : "File under matter"}
      </button>
      {open && (
        <Modal title="File under matter" onClose={() => setOpen(false)}>
          {error && <div className="alert error">{error}</div>}
          <MatterSelect id="vault-move-matter" value={value} onChange={setValue} />
          <p className="muted small">Threads about this Vault move with it. A matter&apos;s ethical wall applies to everything filed under it.</p>
          <div className="modal-actions">
            <button type="button" className="btn secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="btn" onClick={save} disabled={busy}>
              {busy ? "Saving..." : "Save"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

/** Admin switch for legal hold on a matter. */
export function HoldButton({ matterId, hold }: { matterId: string; hold: boolean }) {
  const { busy, error, run } = useAction();
  const toggle = () => {
    if (hold) {
      if (!window.confirm("Lift the legal hold? Files and threads in this matter can be deleted again.")) return;
      run(async () => {
        await api(`/api/matters/${matterId}/hold`, { method: "PUT", body: { on: false } });
      });
      return;
    }
    const reason = window.prompt("Why is this matter on hold? (for example, the case or request)", "");
    if (reason === null) return;
    run(async () => {
      await api(`/api/matters/${matterId}/hold`, { method: "PUT", body: { on: true, reason } });
    });
  };
  return (
    <>
      <button className="btn secondary" onClick={toggle} disabled={busy} data-testid="hold-button">
        <ShieldAlert size={15} /> {hold ? "Lift legal hold" : "Legal hold"}
      </button>
      {error && <span className="small error-text">{error}</span>}
    </>
  );
}
