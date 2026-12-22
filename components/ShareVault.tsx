"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Briefcase, Building2, Lock, Share2 } from "lucide-react";
import { api } from "@/lib/client";
import { Choices } from "./Choices";
import { PeoplePicker } from "./PeoplePicker";
import { Panel } from "./Wizard";

type Role = "view" | "edit";
type Member = { user_id: string; name: string; email: string; role: Role };
type Person = { id: string; name: string; email: string; firm_role: string };
type Visibility = "firm" | "private" | "matter";
type Sharing = { visibility: Visibility; createdBy: string | null; canManage: boolean; members: Member[]; people: Person[]; matter: { id: string; name: string } | null };

const ROLES: { value: Role; label: string }[] = [
  { value: "view", label: "Can view" },
  { value: "edit", label: "Can edit" },
];
const ADMIN_ROLES = ["owner", "admin"];

/** Share button and dialog for a Vault. People who cannot manage it see who has access, read-only. */
export function ShareVault({ vaultId, canManage }: { vaultId: string; canManage: boolean }) {
  const router = useRouter();
  const [data, setData] = useState<Sharing | null>(null);
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [members, setMembers] = useState<Member[]>([]);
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
        <Panel title="Share Vault" onClose={() => setData(null)}>
          {error && <div className="alert error">{error}</div>}
          <Choices
            label="Who can see it"
            value={visibility}
            onChange={setVisibility}
            disabled={!canManage}
            options={[
              { value: "private", label: "Private", hint: "Only you, the people below, and firm admins.", icon: Lock },
              { value: "firm", label: "Everyone in the firm", hint: "Every member can see and edit it.", icon: Building2 },
              ...(data.matter ? [{ value: "matter" as const, label: "The matter team", hint: `Everyone on the team for ${data.matter.name}, plus the people below.`, icon: Briefcase }] : []),
            ]}
          />

          {visibility !== "firm" && (
            <>
              <div className="menu-label share-label">People with access</div>
              {!members.length && <div className="muted small">No one added yet.</div>}
              <PeoplePicker members={members} people={addable} roles={ROLES} firstRole="view" addLabel="Add a person" roleLabel="Access" canEdit={canManage} onChange={setMembers} />
            </>
          )}

          <div className="form-actions">
            <button className="btn secondary" onClick={() => setData(null)}>
              {canManage ? "Cancel" : "Close"}
            </button>
            {canManage && (
              <button className="btn" onClick={save} disabled={busy}>
                {busy ? "Saving..." : "Save"}
              </button>
            )}
          </div>
        </Panel>
      )}
    </>
  );
}
