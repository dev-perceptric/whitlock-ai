"use client";

import { useState } from "react";
import { Check, Copy, FolderInput, Share, Trash2, UserMinus, UserPlus, UsersRound, X } from "lucide-react";
import { api } from "@/lib/client";
import { confirmBox } from "./Confirm";
import { useAction } from "./Matters";
import { Select } from "./Select";
import { Panel, Wizard } from "./Wizard";

type SpaceOption = { id: string; name: string };
type VaultOption = { id: string; name: string };

/** Set up a Space, which shares chosen files, threads and drafts with people outside the firm. */
export function NewSpace({ matterId }: { matterId: string }) {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState({ name: "", description: "" });
  const { busy, error, run, router } = useAction();
  const create = () =>
    void run(async () => {
      const r = await api<{ id: string }>("/api/spaces", { body: { ...d, matterId } });
      router.push(`/spaces/${r.id}`);
    }, false);
  return (
    <>
      <button className="btn secondary" onClick={() => setOpen(true)} title="Share chosen files, threads and drafts with people outside the firm">
        <UsersRound size={16} /> New Space
      </button>
      {open && (
        <Wizard
          title="New Space"
          finish="Create Space"
          finishing="Creating..."
          busy={busy}
          error={error}
          onFinish={create}
          onClose={() => setOpen(false)}
          steps={[
            {
              name: "Basics",
              title: "What is this Space for?",
              hint: "A Space shares chosen files, threads and drafts with people outside the firm. You pick what goes in and who to invite once it's made.",
              check: () => (d.name.trim() ? "" : "Please give the Space a name. Your guests will see it."),
              body: (
                <>
                  <div className="field">
                    <label htmlFor="space-name">Name</label>
                    <input id="space-name" type="text" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} maxLength={160} placeholder="e.g. Client documents" autoComplete="off" aria-required="true" />
                  </div>
                  <div className="field">
                    <label htmlFor="space-desc">
                      Description <span className="muted">(optional)</span>
                    </label>
                    <input id="space-desc" type="text" value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} maxLength={500} placeholder="What will your guests find here?" autoComplete="off" />
                  </div>
                </>
              ),
            },
          ]}
        />
      )}
    </>
  );
}

/** "Add to Space" for a file, thread or draft filed under a matter. */
export function AddToSpace({ matterId, kind, id, small = false }: { matterId: string; kind: "document" | "chat" | "draft"; id: string; small?: boolean }) {
  const [spaces, setSpaces] = useState<SpaceOption[] | null>(null);
  const [done, setDone] = useState("");
  const { busy, error, run } = useAction();
  const open = () =>
    run(async () => {
      const r = await api<{ spaces: SpaceOption[] }>(`/api/spaces?matterId=${matterId}`);
      setSpaces(r.spaces);
    }, false);
  const add = (space: SpaceOption) =>
    run(async () => {
      await api(`/api/spaces/${space.id}/items`, { body: { kind, id } });
      setDone(space.name);
    }, false);
  const close = () => {
    setSpaces(null);
    setDone("");
  };
  return (
    <>
      <button className={`btn ${small ? "ghost sm" : "secondary sm"}`} onClick={open} disabled={busy} data-testid={`add-to-space-${kind}`}>
        <Share size={14} /> Add to Space
      </button>
      {spaces && (
        <Panel title="Add to Space" onClose={close}>
          {error && <div className="alert error">{error}</div>}
          {done && (
            <div className="alert">
              <Check size={15} /> Shared in {done}.{kind === "draft" && " People there see this version until you share it again."}
              {kind === "chat" && " People there see the thread as it is now, with your corrections. New messages stay private until you share it again."}
            </div>
          )}
          {!done && spaces.length === 0 && <p className="muted small">This matter has no Spaces yet. Create one from the matter page.</p>}
          {!done && spaces.length > 0 && (
            <div className="space-pick">
              {spaces.map((s) => (
                <button key={s.id} className="menu-item" onClick={() => add(s)} disabled={busy}>
                  {s.name}
                </button>
              ))}
            </div>
          )}
          <div className="form-actions">
            <button className="btn secondary" onClick={close}>
              Close
            </button>
          </div>
        </Panel>
      )}
    </>
  );
}

export function InviteGuest({ spaceId }: { spaceId: string }) {
  const [link, setLink] = useState("");
  const [sent, setSent] = useState("");
  const [copied, setCopied] = useState(false);
  const { busy, error, run, router } = useAction();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form).entries());
    run(async () => {
      const r = await api<{ emailed: boolean; link: string | null }>(`/api/spaces/${spaceId}/guests`, { body });
      setLink(r.link ?? "");
      setSent(r.emailed ? String(body.email) : "");
      setCopied(false);
      form.reset();
      router.refresh();
    }, false);
  };
  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
  };
  return (
    <form onSubmit={submit} data-testid="invite">
      {error && <div className="alert error">{error}</div>}
      <div className="row matter-add">
        <input name="email" type="email" required maxLength={200} placeholder="guest@client.com" aria-label="Guest email" />
        <input name="name" type="text" maxLength={160} placeholder="Name (optional)" aria-label="Guest name" />
        <button className="btn sm" type="submit" disabled={busy}>
          <UserPlus size={15} /> Invite
        </button>
      </div>
      {sent && <div className="alert small">Invite sent to {sent}. The link works once and expires in 7 days.</div>}
      {link && (
        <div className="alert small invite-link">
          <span>No email service is set up. Send this one-time link yourself (expires in 7 days):</span>
          <code data-testid="invite-link">{link}</code>
          <button type="button" className="btn ghost sm" onClick={copy}>
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
    </form>
  );
}

export function RevokeGuest({ spaceId, guestId, email }: { spaceId: string; guestId: string; email: string }) {
  const { busy, error, run } = useAction();
  const revoke = async () => {
    if (!(await confirmBox(`Revoke ${email}? They lose access at once.`, "Revoke"))) return;
    run(() => api(`/api/spaces/${spaceId}/guests?guestId=${guestId}`, { method: "DELETE" }));
  };
  return (
    <>
      <button className="btn ghost sm" onClick={revoke} disabled={busy} aria-label={`Revoke ${email}`}>
        <UserMinus size={14} /> Revoke
      </button>
      {error && <span className="small error-text">{error}</span>}
    </>
  );
}

export function RemoveItem({ spaceId, itemId, label }: { spaceId: string; itemId: string; label: string }) {
  const { busy, run } = useAction();
  return (
    <button
      className="icon-btn"
      onClick={() => run(() => api(`/api/spaces/${spaceId}/items?itemId=${itemId}`, { method: "DELETE" }))}
      disabled={busy}
      aria-label={`Remove ${label}`}
      title="Remove from Space"
    >
      <X size={15} />
    </button>
  );
}

export function FileUpload({ spaceId, uploadId, vaults }: { spaceId: string; uploadId: string; vaults: VaultOption[] }) {
  const [vaultId, setVaultId] = useState(vaults[0]?.id ?? "");
  const { busy, error, run } = useAction();
  const file = () => run(() => api(`/api/spaces/${spaceId}/uploads/${uploadId}`, { body: { vaultId } }));
  const dismiss = async () => {
    if (!(await confirmBox("Dismiss this upload? The file is deleted.", "Dismiss"))) return;
    run(() => api(`/api/spaces/${spaceId}/uploads/${uploadId}`, { method: "DELETE" }));
  };
  return (
    <span className="row file-upload">
      {vaults.length ? (
        <>
          <Select value={vaultId} onChange={setVaultId} aria-label="Vault to file into" options={vaults.map((v) => ({ value: v.id, label: v.name }))} />
          <button className="btn sm" onClick={file} disabled={busy || !vaultId}>
            <FolderInput size={14} /> File
          </button>
        </>
      ) : (
        <span className="muted small">Add a Vault to this matter to file uploads.</span>
      )}
      <button className="icon-btn" onClick={dismiss} disabled={busy} aria-label="Dismiss upload" title="Dismiss">
        <Trash2 size={15} />
      </button>
      {error && <span className="small error-text">{error}</span>}
    </span>
  );
}

export function DeleteSpace({ spaceId, matterId }: { spaceId: string; matterId: string }) {
  const { busy, error, run, router } = useAction();
  const remove = async () => {
    if (!(await confirmBox("Delete this Space? Guests lose access at once. Files in Vaults are kept.", "Delete"))) return;
    run(async () => {
      await api(`/api/spaces/${spaceId}`, { method: "DELETE" });
      router.push(`/matters/${matterId}?view=work`);
    }, false);
  };
  return (
    <>
      <button className="btn ghost sm danger" onClick={remove} disabled={busy}>
        <Trash2 size={14} /> Delete Space
      </button>
      {error && <span className="small error-text">{error}</span>}
    </>
  );
}
