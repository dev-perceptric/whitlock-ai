"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Briefcase, Building2, Lock, Share2, X } from "lucide-react";
import { api } from "@/lib/client";
import { Modal } from "./Modal";

type Role = "view" | "edit";
type Member = { user_id: string; name: string; email: string; role: Role };
type Person = { id: string; name: string; email: string; firm_role: string };
type Visibility = "firm" | "private" | "matter";
type Sharing = { visibility: Visibility; createdBy: string | null; canManage: boolean; members: Member[]; people: Person[]; matter: { id: string; name: string } | null };

const ADMIN_ROLES = ["owner", "admin"];

/** Share button and dialog for a Vault. People who cannot manage it see who has access, read-only. */
export function ShareVault({ vaultId, canManage }: { vaultId: string; canManage: boolean }) {
  const router = useRouter();
  const [data, setData] = useState<Sharing | null>(null);
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [members, setMembers] = useState<Member[]>([]);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function open() {
    setError("");
    try {
      const r = await api<Sharing>(`/api/vaults/${vaultId}/sharing`);
      setData(r);
      setVisibility(r.visibility);
      setMembers(r.members);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function add() {
    const p = data?.people.find((x) => x.id === pick);
    if (!p || members.some((m) => m.user_id === p.id)) return;
    setMembers((m) => [...m, { user_id: p.id, name: p.name, email: p.email, role: "view" }]);
    setPick("");
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      await api(`/api/vaults/${vaultId}/sharing`, {
        method: "PUT",
        body: { visibility, members: members.map((m) => ({ userId: m.user_id, role: m.role })) },
      });
      setData(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // People who could be added: not already in, not the creator, not an admin (admins see every Vault).
  const addable = (data?.people ?? []).filter((p) => !members.some((m) => m.user_id === p.id) && p.id !== data?.createdBy && !ADMIN_ROLES.includes(p.firm_role));

  return (
    <>
      <button className="btn secondary" onClick={open}>
        <Share2 size={15} /> Share
      </button>
      {error && !data && <span className="small error-text">{error}</span>}
      {data && (
        <Modal title="Share Vault" onClose={() => setData(null)}>
          {error && <div className="alert error">{error}</div>}
          <div className="share-options">
            <button className={`share-option ${visibility === "private" ? "on" : ""}`} disabled={!canManage} onClick={() => setVisibility("private")}>
              <Lock size={16} />
              <span>
                <b>Private</b>
                <span className="muted small">Only you, the people below, and firm admins.</span>
              </span>
            </button>
            <button className={`share-option ${visibility === "firm" ? "on" : ""}`} disabled={!canManage} onClick={() => setVisibility("firm")}>
              <Building2 size={16} />
              <span>
                <b>Everyone in the firm</b>
                <span className="muted small">Every member can see and edit it.</span>
              </span>
            </button>
            {data.matter && (
              <button className={`share-option ${visibility === "matter" ? "on" : ""}`} disabled={!canManage} onClick={() => setVisibility("matter")}>
                <Briefcase size={16} />
                <span>
                  <b>The matter team</b>
                  <span className="muted small">Everyone on the team for {data.matter.name}, plus the people below.</span>
                </span>
              </button>
            )}
          </div>

          {visibility !== "firm" && (
            <>
              <div className="menu-label share-label">People with access</div>
              {!members.length && <div className="muted small">No one added yet.</div>}
              {members.map((m) => (
                <div className="share-row" key={m.user_id}>
                  <span className="share-who">
                    <b>{m.name}</b>
                    <span className="muted small">{m.email}</span>
                  </span>
                  <select
                    aria-label={`Access for ${m.name}`}
                    value={m.role}
                    disabled={!canManage}
                    onChange={(e) => setMembers((all) => all.map((x) => (x.user_id === m.user_id ? { ...x, role: e.target.value as Role } : x)))}
                  >
                    <option value="view">Can view</option>
                    <option value="edit">Can edit</option>
                  </select>
                  {canManage && (
                    <button className="icon-btn" aria-label={`Remove ${m.name}`} onClick={() => setMembers((all) => all.filter((x) => x.user_id !== m.user_id))}>
                      <X size={15} />
                    </button>
                  )}
                </div>
              ))}
              {canManage && (
                <div className="share-add">
                  <select aria-label="Add a person" value={pick} onChange={(e) => setPick(e.target.value)}>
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
                </div>
              )}
            </>
          )}

          <div className="modal-actions">
            <button className="btn secondary" onClick={() => setData(null)}>
              {canManage ? "Cancel" : "Close"}
            </button>
            {canManage && (
              <button className="btn" onClick={save} disabled={busy}>
                {busy ? "Saving..." : "Save"}
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
