"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, FolderPlus, MessageSquare, MoreHorizontal, PenLine, Plus, Table2, Trash2, Upload, Workflow } from "lucide-react";
import { api } from "@/lib/client";
import { Modal } from "./Modal";
import { ShareVault } from "./ShareVault";
import { ImportFiles } from "./Connectors";

function useOutside(onOut: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onOut();
    window.addEventListener("mousedown", f);
    return () => window.removeEventListener("mousedown", f);
  }, [onOut]);
  return ref;
}

/** "+ New" menu, Upload, New folder and the "..." menu on a Vault page. */
export function VaultActions({
  vaultId,
  vaultName,
  folderId,
  canEdit,
  canManage,
  sets,
}: {
  vaultId: string;
  /** Column sets from the firm's Library, for "Start with columns". */
  sets: { id: string; name: string; count: number }[];
  vaultName: string;
  folderId: string | null;
  canEdit: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const [menu, setMenu] = useState<"" | "new" | "more">("");
  const [modal, setModal] = useState<"" | "table" | "folder">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uploadMsg, setUploadMsg] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const ref = useOutside(() => setMenu(""));

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploadMsg(`Uploading ${files.length} ${files.length === 1 ? "file" : "files"}...`);
    const form = new FormData();
    Array.from(files).forEach((f) => form.append("files", f));
    if (folderId) form.append("folderId", folderId);
    try {
      const r = await api<{ results: { filename: string; ok: boolean; error?: string }[] }>(`/api/vaults/${vaultId}/documents`, { form });
      const bad = r.results.filter((x) => !x.ok);
      setUploadMsg(bad.length ? bad.map((b) => `${b.filename}: ${b.error}`).join(" · ") : "");
    } catch (err) {
      setUploadMsg((err as Error).message);
    } finally {
      if (file.current) file.current.value = "";
      router.refresh();
    }
  }

  // Let the files table accept dropped files.
  useEffect(() => {
    const onDrop = (e: Event) => upload((e as CustomEvent<FileList>).detail);
    window.addEventListener("wl-drop-files", onDrop);
    return () => window.removeEventListener("wl-drop-files", onDrop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folderId]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget).entries());
    setBusy(true);
    setError("");
    try {
      if (modal === "table") {
        const r = await api<{ id: string }>(`/api/vaults/${vaultId}/review-tables`, { body });
        router.push(`/vault/${vaultId}/review/${r.id}`);
      } else {
        const r = await api<{ id: string }>(`/api/vaults/${vaultId}/folders`, { body });
        router.push(`/vault/${vaultId}?folder=${r.id}`);
        setModal("");
        setBusy(false);
      }
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function deleteVault() {
    setMenu("");
    if (!window.confirm(`Delete "${vaultName}" and all its files? This cannot be undone.`)) return;
    try {
      await api(`/api/vaults/${vaultId}`, { method: "DELETE" });
      router.push("/vault");
      router.refresh();
    } catch (err) {
      window.alert((err as Error).message);
    }
  }

  return (
    <div className="row" ref={ref} style={{ flexWrap: "nowrap" }}>
      {uploadMsg && <span className="small" style={{ color: uploadMsg.startsWith("Uploading") ? "var(--muted)" : "var(--red)", maxWidth: 360 }}>{uploadMsg}</span>}
      <ShareVault vaultId={vaultId} canManage={canManage} />
      {canEdit && (
        <button className="btn secondary" onClick={() => setModal("folder")}>
          <FolderPlus size={15} /> New folder
        </button>
      )}
      {canEdit && (
        <button className="btn secondary" onClick={() => file.current?.click()}>
          <Upload size={15} /> Upload
        </button>
      )}
      {canEdit && <ImportFiles vaultId={vaultId} folderId={folderId} />}
      <input ref={file} type="file" multiple accept=".pdf,.docx,.txt,.md" style={{ display: "none" }} onChange={(e) => upload(e.target.files)} data-testid="file-input" />
      <div className="rel">
        <button className="btn" onClick={() => setMenu(menu === "new" ? "" : "new")}>
          <Plus size={16} /> New <ChevronDown size={14} />
        </button>
        {menu === "new" && (
          <div className="menu" style={{ right: 0, top: 42, width: 250 }}>
            <div className="menu-label">Query this Vault</div>
            <button className="menu-item" onClick={() => router.push(`/chat?vault=${vaultId}`)}>
              <MessageSquare size={16} /> New thread
            </button>
            {canEdit && (
              <button className="menu-item" onClick={() => { setMenu(""); setModal("table"); }}>
                <Table2 size={16} /> New review table
              </button>
            )}
            <button className="menu-item" onClick={() => router.push(`/chat?vault=${vaultId}&mode=draft`)}>
              <PenLine size={16} /> Draft document
            </button>
            <button className="menu-item" onClick={() => router.push("/workflows")}>
              <Workflow size={16} /> Run a workflow
            </button>
          </div>
        )}
      </div>
      {canManage && (
        <div className="rel">
          <button className="icon-btn" style={{ width: 36, height: 36 }} onClick={() => setMenu(menu === "more" ? "" : "more")} aria-label="More">
            <MoreHorizontal size={18} />
          </button>
          {menu === "more" && (
            <div className="menu" style={{ right: 0, top: 42 }}>
              <button className="menu-item danger" onClick={deleteVault}>
                <Trash2 size={15} /> Delete Vault
              </button>
            </div>
          )}
        </div>
      )}

      {modal && (
        <Modal title={modal === "table" ? "New review table" : "New folder"} onClose={() => setModal("")}>
          <form onSubmit={submit}>
            {error && <div className="alert error">{error}</div>}
            <div className="field">
              <label htmlFor="m-name">Name</label>
              <input id="m-name" name="name" type="text" required maxLength={120} autoFocus autoComplete="off" placeholder={modal === "table" ? "e.g. Key terms" : "e.g. Executed agreements"} />
            </div>
            {modal === "table" && (
              <div className="field">
                <label htmlFor="m-preset">Start with columns</label>
                <select id="m-preset" name="preset" defaultValue="">
                  <option value="">Empty table</option>
                  {sets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.count} {s.count === 1 ? "column" : "columns"})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setModal("")}>
                Cancel
              </button>
              <button className="btn" type="submit" disabled={busy}>
                {busy ? "Creating..." : "Create"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
