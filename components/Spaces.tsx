"use client";

import { useState } from "react";
import { Check, Copy, FolderInput, Plus, Share, Trash2, UserMinus, UserPlus, X } from "lucide-react";
import { api } from "@/lib/client";
import { Modal } from "./Modal";
import { useAction } from "./Matters";

type SpaceOption = { id: string; name: string };
type VaultOption = { id: string; name: string };

export function NewSpace({ matterId }: { matterId: string }) {
  const [open, setOpen] = useState(false);
  const { busy, error, run, router } = useAction();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = { ...Object.fromEntries(new FormData(e.currentTarget).entries()), matterId };
    run(async () => {
      const r = await api<{ id: string }>("/api/spaces", { body });
      router.push(`/spaces/${r.id}`);
    }, false);
  };
  return (
    <>
      <button className="btn secondary sm" onClick={() => setOpen(true)}>
        <Plus size={15} /> New Space
      </button>
      {open && (
        <Modal title="New Space" onClose={() => setOpen(false)}>
          <form onSubmit={submit}>
            {error && <div className="alert error">{error}</div>}
            <p className="muted small">A Space shares chosen files, threads and drafts with people outside the firm.</p>
            <div className="field">
              <label htmlFor="space-name">Name</label>
              <input id="space-name" name="name" required maxLength={160} placeholder="e.g. Client documents" autoFocus autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="space-desc">Description</label>
              <input id="space-desc" name="description" maxLength={500} placeholder="What is this Space for?" autoComplete="off" />
            </div>
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className="btn" type="submit" disabled={busy}>
                {busy ? "Creating..." : "Create Space"}
              </button>
            </div>
          </form>
        </Modal>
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
        <Modal title="Add to Space" onClose={close}>
          {error && <div className="alert error">{error}</div>}
          {done && (
            <div className="alert">
              <Check size={15} /> Shared in {done}.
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
          <div className="modal-actions">
            <button className="btn secondary" onClick={close}>
              Close
            </button>
          </div>
        </Modal>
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
  const revoke = () => {
    if (!window.confirm(`Revoke ${email}? They lose access at once.`)) return;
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
  const dismiss = () => {
    if (!window.confirm("Dismiss this upload? The file is deleted.")) return;
    run(() => api(`/api/spaces/${spaceId}/uploads/${uploadId}`, { method: "DELETE" }));
  };
  return (
    <span className="row file-upload">
      {vaults.length ? (
        <>
          <select value={vaultId} onChange={(e) => setVaultId(e.target.value)} aria-label="Vault to file into">
            {vaults.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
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
  const remove = () => {
    if (!window.confirm("Delete this Space? Guests lose access at once. Files in Vaults are kept.")) return;
    run(async () => {
      await api(`/api/spaces/${spaceId}`, { method: "DELETE" });
      router.push(`/matters/${matterId}`);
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
