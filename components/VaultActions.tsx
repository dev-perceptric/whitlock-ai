"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FolderPlus, FolderUp, MessageSquare, MoreHorizontal, PenLine, Plus, Table2, Trash2, Upload, Workflow } from "lucide-react";
import { api } from "@/lib/client";
import { ACCEPT, fromInput, queueUpload, type PickedFile } from "@/lib/pick-files";
import { Choices } from "./Choices";
import { confirmBox, noticeBox } from "./Confirm";
import { ImportFiles } from "./Connectors";
import { TrackContracts } from "./ContractTracking";
import { DdMemoButton } from "./DdMemoButton";
import { FileUnderMatter, useAction } from "./Matters";
import { ShareVault } from "./ShareVault";
import { ToolMenu } from "./ToolMenu";
import { Wizard } from "./Wizard";

type ColumnSet = { id: string; name: string; count: number };
const ICON = 16;

/** The top bar of a Vault page: share it, add files, start something new, and the settings that are changed once. */
export function VaultActions({
  vaultId,
  vaultName,
  folderId,
  canEdit,
  canManage,
  matter,
  tracking,
  sets,
}: {
  vaultId: string;
  /** Column sets from the firm's Library, for "Start with columns". */
  sets: ColumnSet[];
  matter: { id: string; name: string } | null;
  /** Dates are read from the signed contracts here. */
  tracking: boolean;
  vaultName: string;
  folderId: string | null;
  canEdit: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const [modal, setModal] = useState<"" | "table" | "folder">("");
  const file = useRef<HTMLInputElement>(null);
  const folderPick = useRef<HTMLInputElement>(null);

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
    <div className="row vault-tools">
      <ShareVault vaultId={vaultId} canManage={canManage} />
      <input ref={file} type="file" multiple accept={ACCEPT} style={{ display: "none" }} onChange={(e) => upload(e.target.files)} data-testid="file-input" />
      <input ref={folderPick} type="file" multiple style={{ display: "none" }} onChange={(e) => upload(e.target.files)} data-testid="folder-input" />
      {canEdit && (
        <ToolMenu label="Add files" icon={<Upload size={15} />} testId="vault-add">
          <button type="button" className="btn secondary" onClick={() => file.current?.click()}>
            <Upload size={ICON} /> Upload files
          </button>
          <button type="button" className="btn secondary" onClick={() => folderPick.current?.click()} title="Its subfolders are kept">
            <FolderUp size={ICON} /> Upload a folder
          </button>
          <ImportFiles vaultId={vaultId} folderId={folderId} />
        </ToolMenu>
      )}
      <ToolMenu main label="New" icon={<Plus size={ICON} />} testId="vault-new">
        <Link className="btn secondary" href={`/chat?vault=${vaultId}`}>
          <MessageSquare size={ICON} /> Thread
        </Link>
        <Link className="btn secondary" href={`/chat?vault=${vaultId}&mode=draft`}>
          <PenLine size={ICON} /> Draft document
        </Link>
        {canEdit && (
          <button type="button" className="btn secondary" onClick={() => setModal("table")} data-testid="new-table">
            <Table2 size={ICON} /> Review table
          </button>
        )}
        {canEdit && !folderId && <DdMemoButton vaultId={vaultId} />}
        <Link className="btn secondary" href="/workflows">
          <Workflow size={ICON} /> Workflow run
        </Link>
        {canEdit && <span className="menu-sep" />}
        {canEdit && (
          <button type="button" className="btn secondary" onClick={() => setModal("folder")}>
            <FolderPlus size={ICON} /> Folder
          </button>
        )}
      </ToolMenu>
      {canManage && (
        <ToolMenu iconOnly label="More" icon={<MoreHorizontal size={18} />} testId="vault-more">
          {!folderId && <FileUnderMatter vaultId={vaultId} matter={matter} />}
          {!folderId && <TrackContracts vaultId={vaultId} on={tracking} />}
          {!folderId && <span className="menu-sep" />}
          <button type="button" className="btn danger" onClick={deleteVault}>
            <Trash2 size={ICON} /> Delete Vault
          </button>
        </ToolMenu>
      )}

      {modal === "table" && <NewTable vaultId={vaultId} sets={sets} onClose={() => setModal("")} />}
      {modal === "folder" && <NewFolder vaultId={vaultId} onClose={() => setModal("")} />}
    </div>
  );
}

/** The one button on a Vault with no review tables. */
export function NewTableButton({ vaultId, sets }: { vaultId: string; sets: ColumnSet[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)} data-testid="first-table">
        <Plus size={ICON} /> New review table
      </button>
      {open && <NewTable vaultId={vaultId} sets={sets} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Set up a review table: its name, and the columns it starts with. */
function NewTable({ vaultId, sets, onClose }: { vaultId: string; sets: ColumnSet[]; onClose: () => void }) {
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
