"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowUp, Download, FolderInput, Trash2, X } from "lucide-react";
import { EmptyState } from "./EmptyState";
import { NewVersion } from "./NewVersion";
import { api } from "@/lib/client";
import { fromDrop } from "@/lib/pick-files";
import { docTypeColor } from "@/lib/doctype";
import { FileIcon, FolderIcon } from "./FileIcon";

type Folder = { id: string; name: string; files: number; created_at: string };
type Doc = {
  id: string;
  filename: string;
  status: string;
  error: string | null;
  page_count: number;
  size_bytes: number;
  doc_type: string;
  created_at: string;
  version?: number;
  /** A near copy of this file already in the Vault. */
  duplicate_name?: string | null;
  /** The email this file came attached to. */
  parent_name?: string | null;
  attachments?: number;
};

/** Dropped files and folders go to the Vault's upload list (see VaultActions). */
async function dropped(data: DataTransfer) {
  const files = await fromDrop(data);
  window.dispatchEvent(new CustomEvent("wl-drop-files", { detail: files }));
}

function when(s: string) {
  const d = new Date(s);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

function size(b: number) {
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`;
}

export function FileTable({
  vaultId,
  folders,
  docs,
  allFolders,
  inFolder,
  readOnly = false,
}: {
  vaultId: string;
  folders: Folder[];
  docs: Doc[];
  allFolders: { id: string; name: string }[];
  inFolder: boolean;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [asc, setAsc] = useState(true);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);

  const sorted = [...docs].sort((a, b) => (asc ? 1 : -1) * a.filename.localeCompare(b.filename));
  const sortedFolders = [...folders].sort((a, b) => (asc ? 1 : -1) * a.name.localeCompare(b.name));
  const allOn = docs.length > 0 && sel.size === docs.length;

  function toggle(id: string) {
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  async function bulkDelete() {
    if (!window.confirm(`Delete ${sel.size} ${sel.size === 1 ? "file" : "files"}? This cannot be undone.`)) return;
    setBusy(true);
    for (const id of sel) await api(`/api/documents/${id}`, { method: "DELETE" }).catch(() => {});
    setSel(new Set());
    setBusy(false);
    router.refresh();
  }

  async function move(folderId: string) {
    setBusy(true);
    for (const id of sel) await api(`/api/documents/${id}`, { method: "PATCH", body: { folderId: folderId || null } }).catch(() => {});
    setSel(new Set());
    setBusy(false);
    router.refresh();
  }

  async function deleteFolder(f: Folder) {
    if (!window.confirm(`Delete the folder "${f.name}"? Its files move back to the top of the Vault.`)) return;
    await api(`/api/folders/${f.id}`, { method: "DELETE" });
    router.refresh();
  }

  const empty = folders.length === 0 && docs.length === 0;

  return (
    <div
      onDragOver={(e) => {
        if (readOnly) return;
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        if (readOnly) return;
        e.preventDefault();
        setDrag(false);
        void dropped(e.dataTransfer);
      }}
      style={drag ? { outline: "2px dashed var(--line-2)", outlineOffset: 6, borderRadius: 12 } : undefined}
    >
      {!readOnly && sel.size > 0 && (
        <div className="bulk">
          <span>{sel.size} selected</span>
          <span className="spacer" />
          <FolderInput size={15} />
          <select aria-label="Move to folder" value="none" disabled={busy} onChange={(e) => move(e.target.value)}>
            <option value="none" disabled>
              Move to...
            </option>
            <option value="">Top of Vault</option>
            {allFolders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <button className="btn secondary sm" onClick={bulkDelete} disabled={busy}>
            <Trash2 size={14} /> Delete
          </button>
          <button className="icon-btn" style={{ color: "#fff" }} onClick={() => setSel(new Set())} aria-label="Clear selection">
            <X size={16} />
          </button>
        </div>
      )}
      {empty ? (
        <Nothing inFolder={inFolder} />
      ) : (
        <table className="dtable">
          <thead>
            <tr>
              <th className="check-col">
                <input type="checkbox" aria-label="Select all" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(docs.map((d) => d.id)))} />
              </th>
              <th style={{ cursor: "pointer" }} onClick={() => setAsc(!asc)}>
                Name <ArrowUp size={13} style={{ verticalAlign: -2, transform: asc ? "" : "rotate(180deg)" }} />
              </th>
              <th>Document type</th>
              <th className="num">Pages</th>
              <th className="num">Size</th>
              <th>Updated</th>
              <th style={{ width: 70 }} />
            </tr>
          </thead>
          <tbody>
            {sortedFolders.map((f) => (
              <tr key={f.id} className="link" onClick={() => router.push(`/vault/${vaultId}?folder=${f.id}`)}>
                <td />
                <td>
                  <div className="name">
                    <FolderIcon />
                    <span>{f.name}</span>
                  </div>
                </td>
                <td className="dim">Folder</td>
                <td className="num">{f.files} {f.files === 1 ? "file" : "files"}</td>
                <td className="num" />
                <td className="dim">{when(f.created_at)}</td>
                <td className="num" onClick={(e) => e.stopPropagation()}>
                  <button className="icon-btn" aria-label={`Delete folder ${f.name}`} onClick={() => deleteFolder(f)}>
                    <Trash2 size={15} />
                  </button>
                </td>
              </tr>
            ))}
            {sorted.map((d) => (
              <tr key={d.id} className={sel.has(d.id) ? "selected" : ""}>
                <td>
                  <input type="checkbox" aria-label={`Select ${d.filename}`} checked={sel.has(d.id)} onChange={() => toggle(d.id)} />
                </td>
                <td style={{ maxWidth: 420 }}>
                  <div className="name">
                    <FileIcon name={d.filename} />
                    {d.status === "ready" ? (
                      <Link href={`/vault/${vaultId}/documents/${d.id}`}>
                        <span>{d.filename}</span>
                      </Link>
                    ) : (
                      <span>{d.filename}</span>
                    )}
                    {(d.version ?? 1) > 1 && (
                      <span className="pill" title={`Version ${d.version}`}>
                        v{d.version}
                      </span>
                    )}
                    {d.duplicate_name && (
                      <span className="file-tag" data-testid="near-duplicate" title={`Almost the same text as ${d.duplicate_name}`}>
                        Near copy of {d.duplicate_name}
                      </span>
                    )}
                    {d.parent_name && (
                      <span className="file-tag" data-testid="attached-to" title={`Attached to the email ${d.parent_name}`}>
                        Attached to {d.parent_name}
                      </span>
                    )}
                    {(d.attachments ?? 0) > 0 && (
                      <span className="file-tag" data-testid="attachment-count">
                        {d.attachments} {d.attachments === 1 ? "attachment" : "attachments"}
                      </span>
                    )}
                  </div>
                  {d.error && <div className="small" style={{ color: d.status === "failed" ? "var(--red)" : "#7a5512", marginLeft: 28 }}>{d.error}</div>}
                </td>
                <td>
                  {d.status === "ready" ? (
                    <span className="pill">
                      <span className="dot" style={{ background: docTypeColor(d.doc_type) }} />
                      {d.doc_type || "Other"}
                    </span>
                  ) : (
                    <span className={`pill ${d.status === "failed" ? "red" : "amber"}`}>{d.status === "failed" ? "Failed" : "Processing"}</span>
                  )}
                </td>
                <td className="num">{d.page_count || "—"}</td>
                <td className="num">{size(d.size_bytes)}</td>
                <td className="dim">{when(d.created_at)}</td>
                <td className="num">
                  <span className="row" style={{ gap: 2, justifyContent: "flex-end", flexWrap: "nowrap" }} onClick={(e) => e.stopPropagation()}>
                    {!readOnly && d.status === "ready" && <NewVersion documentId={d.id} filename={d.filename} small />}
                    <a className="icon-btn" href={`/api/documents/${d.id}/file`} aria-label={`Download ${d.filename}`} title="Download">
                      <Download size={15} />
                    </a>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const UPLOAD_HINT = "Drop files or folders here, or use Upload. PDF, DOCX, TXT, MD, EML and MSG up to 200 MB each, or a ZIP up to 5 GB.";

function Nothing({ inFolder }: { inFolder: boolean }) {
  if (inFolder)
    return (
      <EmptyState figure="folder" title="This folder is empty">
        {UPLOAD_HINT}
      </EmptyState>
    );
  return (
    <EmptyState figure="files" title="No files yet">
      {UPLOAD_HINT}
    </EmptyState>
  );
}
