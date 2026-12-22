"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, FolderPlus, FolderUp, MessageSquare, MoreHorizontal, PenLine, Plus, Table2, Trash2, Upload, Workflow } from "lucide-react";
import { api } from "@/lib/client";
import { ACCEPT, fromInput, queueUpload, type PickedFile } from "@/lib/pick-files";
import { Choices } from "./Choices";
import { confirmBox, noticeBox } from "./Confirm";
import { useAction } from "./Matters";
import { ShareVault } from "./ShareVault";
import { ImportFiles } from "./Connectors";
import { Wizard } from "./Wizard";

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
  const file = useRef<HTMLInputElement>(null);
  const folderPick = useRef<HTMLInputElement>(null);
  const ref = useOutside(() => setMenu(""));

  // Uploads go to the upload list on the page (UploadQueue), which sends them straight to storage.
  function upload(list: FileList | null) {
    queueUpload(fromInput(list));
    if (file.current) file.current.value = "";
    if (folderPick.current) folderPick.current.value = "";
  }

  // Let the files table accept dropped files and folders.
  useEffect(() => {
    const onDrop = (e: Event) => queueUpload((e as CustomEvent<PickedFile[]>).detail);
    window.addEventListener("wl-drop-files", onDrop);
    return () => window.removeEventListener("wl-drop-files", onDrop);
  }, []);

  // Folder pickers need these non-standard attributes, which React does not type.
  useEffect(() => {
    folderPick.current?.setAttribute("webkitdirectory", "");
    folderPick.current?.setAttribute("directory", "");
  }, []);

  async function deleteVault() {
    setMenu("");
    if (!(await confirmBox(`Delete "${vaultName}" and all its files? This cannot be undone.`, "Delete"))) return;
    try {
      await api(`/api/vaults/${vaultId}`, { method: "DELETE" });
      router.push("/vault");
      router.refresh();
    } catch (err) {
      await noticeBox((err as Error).message);
    }
  }

  return (
    <div className="row" ref={ref} style={{ flexWrap: "nowrap" }}>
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
      {canEdit && (
        <button className="btn secondary" onClick={() => folderPick.current?.click()} title="Upload a whole folder, keeping its subfolders">
          <FolderUp size={15} /> Upload folder
        </button>
      )}
      {canEdit && <ImportFiles vaultId={vaultId} folderId={folderId} />}
      <input ref={file} type="file" multiple accept={ACCEPT} style={{ display: "none" }} onChange={(e) => upload(e.target.files)} data-testid="file-input" />
      <input ref={folderPick} type="file" multiple style={{ display: "none" }} onChange={(e) => upload(e.target.files)} data-testid="folder-input" />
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

      {modal === "table" && <NewTable vaultId={vaultId} sets={sets} onClose={() => setModal("")} />}
      {modal === "folder" && <NewFolder vaultId={vaultId} onClose={() => setModal("")} />}
    </div>
  );
}

/** Set up a review table: its name, and the columns it starts with. */
function NewTable({ vaultId, sets, onClose }: { vaultId: string; sets: { id: string; name: string; count: number }[]; onClose: () => void }) {
  const { busy, error, run, router } = useAction();
  const [name, setName] = useState("");
  const [preset, setPreset] = useState("");
  const create = () =>
    void run(async () => {
      const r = await api<{ id: string }>(`/api/vaults/${vaultId}/review-tables`, { body: { name, preset } });
      router.push(`/vault/${vaultId}/review/${r.id}`);
    });
  const columns = [{ value: "", label: "Empty table", hint: "Start with no columns and add your own." }, ...sets.map((s) => ({ value: s.id, label: s.name, hint: `${s.count} ${s.count === 1 ? "column" : "columns"}` }))];
  return (
    <Wizard
      title="New review table"
      finish="Create table"
      finishing="Creating..."
      busy={busy}
      error={error}
      onFinish={create}
      onClose={onClose}
      figure="table"
      steps={[
        {
          name: "Name",
          title: "What should we call the table?",
          hint: "A review table asks the same questions of every file in the Vault, one column per question.",
          check: () => (name.trim() ? "" : "Please give the table a name, so you can find it later."),
          body: (
            <div className="field">
              <label htmlFor="m-name">Name</label>
              <input id="m-name" type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" placeholder="e.g. Key terms" aria-required="true" />
            </div>
          ),
        },
        { name: "Columns", title: "Which columns should it start with?", hint: "Column sets come from your firm's Library. You can add or remove columns later.", body: <Choices label="Start with columns" value={preset} onChange={setPreset} options={columns} /> },
      ]}
    />
  );
}

function NewFolder({ vaultId, onClose }: { vaultId: string; onClose: () => void }) {
  const { busy, error, run, router } = useAction();
  const [name, setName] = useState("");
  const create = () =>
    void run(async () => {
      const r = await api<{ id: string }>(`/api/vaults/${vaultId}/folders`, { body: { name } });
      router.push(`/vault/${vaultId}?folder=${r.id}`);
      onClose();
    });
  return (
    <Wizard
      title="New folder"
      finish="Create folder"
      finishing="Creating..."
      busy={busy}
      error={error}
      onFinish={create}
      onClose={onClose}
      steps={[
        {
          name: "Name",
          title: "What goes in this folder?",
          check: () => (name.trim() ? "" : "Please give the folder a name."),
          body: (
            <div className="field">
              <label htmlFor="m-name">Name</label>
              <input id="m-name" type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" placeholder="e.g. Executed agreements" aria-required="true" />
            </div>
          ),
        },
      ]}
    />
  );
}
