"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowUp, Copy, Download, FolderInput, Paperclip, PenLine, Trash2, TriangleAlert, X } from "lucide-react";
import { EmptyState } from "./EmptyState";
import { NewVersion } from "./NewVersion";
import { api, downloadPost } from "@/lib/client";
import { fromDrop } from "@/lib/pick-files";
import { docTypeColor } from "@/lib/doctype";
import { FileIcon, FolderIcon } from "./FileIcon";
import { Select } from "./Select";
import { confirmBox, noticeBox } from "./Confirm";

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

type SortKey = "name" | "type" | "pages" | "size" | "date";
const SORTS: Record<SortKey, (a: Doc, b: Doc) => number> = {
  name: (a, b) => a.filename.localeCompare(b.filename, undefined, { numeric: true }),
  type: (a, b) => a.doc_type.localeCompare(b.doc_type) || a.filename.localeCompare(b.filename),
  pages: (a, b) => a.page_count - b.page_count,
  size: (a, b) => a.size_bytes - b.size_bytes,
  date: (a, b) => a.created_at.localeCompare(b.created_at),
};
const COLUMNS: { key: SortKey; label: string; num?: boolean }[] = [
  { key: "name", label: "Name" },
  { key: "type", label: "Document type" },
  { key: "pages", label: "Pages", num: true },
  { key: "size", label: "Size", num: true },
  { key: "date", label: "Updated" },
];
/** A short list is quicker to read than to filter. */
const FILTER_FROM = 8;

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
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<SortKey>("name");
  const [renaming, setRenaming] = useState<{ id: string; name: string; folder: boolean } | null>(null);
  const lastPick = useRef<string | null>(null);

  const words = filter.trim().toLowerCase();
  const matches = (name: string, type = "") => `${name} ${type}`.toLowerCase().includes(words);
  const sorted = docs.filter((d) => matches(d.filename, d.doc_type)).sort((a, b) => (asc ? 1 : -1) * SORTS[sort](a, b));
  const sortedFolders = folders.filter((f) => matches(f.name)).sort((a, b) => (asc || sort !== "name" ? 1 : -1) * a.name.localeCompare(b.name));
  const allOn = sorted.length > 0 && sorted.every((d) => sel.has(d.id));

  function sortBy(key: SortKey) {
    setAsc(key === sort ? !asc : true);
    setSort(key);
  }

  /** Pick one file. With Shift, pick every file from the last one to here. */
  function pick(id: string, range: boolean) {
    const ids = sorted.map((d) => d.id);
    const from = range && lastPick.current ? ids.indexOf(lastPick.current) : -1;
    const to = ids.indexOf(id);
    const group = from < 0 ? [id] : ids.slice(Math.min(from, to), Math.max(from, to) + 1);
    const on = !sel.has(id);
    setSel((s) => {
      const n = new Set(s);
      group.forEach((x) => (on ? n.add(x) : n.delete(x)));
      return n;
    });
    lastPick.current = id;
  }

  /** Do one thing to every picked file. Files that fail stay picked, with the reason shown. */
  async function each(what: string, act: (id: string) => Promise<unknown>) {
    setBusy(true);
    setError("");
    const failed: { id: string; why: string }[] = [];
    for (const id of sel) await act(id).catch((err: Error) => failed.push({ id, why: err.message }));
    setSel(new Set(failed.map((f) => f.id)));
    if (failed.length) setError(`${failed.length} ${failed.length === 1 ? "file was" : "files were"} not ${what}: ${failed[0].why}`);
    setBusy(false);
    router.refresh();
  }

  async function bulkDelete() {
    if (!(await confirmBox(`Delete ${sel.size} ${sel.size === 1 ? "file" : "files"}? This cannot be undone.`, "Delete"))) return;
    await each("deleted", (id) => api(`/api/documents/${id}`, { method: "DELETE" }));
  }

  const move = (folderId: string) => each("moved", (id) => api(`/api/documents/${id}`, { method: "PATCH", body: { folderId: folderId || null } }));

  async function download() {
    setBusy(true);
    setError("");
    await downloadPost("/api/documents/zip", { ids: [...sel] }, "Whitlock files.zip").catch((err: Error) => setError(err.message));
    setBusy(false);
  }

  async function rename(e: React.FormEvent) {
    e.preventDefault();
    if (!renaming) return;
    const { id, name, folder } = renaming;
    try {
      await api(folder ? `/api/folders/${id}` : `/api/documents/${id}`, { method: "PATCH", body: folder ? { name } : { filename: name } });
      setRenaming(null);
      setError("");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const renameForm = renaming && (
    <form className="row tight rename" onSubmit={rename} onClick={(e) => e.stopPropagation()}>
      <input autoFocus aria-label="New name" value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} onKeyDown={(e) => e.key === "Escape" && setRenaming(null)} data-testid="file-rename" />
      <button className="btn sm">Save</button>
      <button type="button" className="btn secondary sm" onClick={() => setRenaming(null)}>
        Cancel
      </button>
    </form>
  );

  async function deleteFolder(f: Folder) {
    if (!(await confirmBox(`Delete the folder "${f.name}"? Its files move back to the top of the Vault.`, "Delete"))) return;
    try {
      await api(`/api/folders/${f.id}`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      await noticeBox((err as Error).message);
    }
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
      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}
      {sel.size > 0 && (
        <div className="bulk">
          <span>{sel.size} selected</span>
          <span className="spacer" />
          <button className="btn secondary sm" onClick={download} disabled={busy} data-testid="zip-download">
            <Download size={14} /> Download
          </button>
          {!readOnly && (
            <>
          <FolderInput size={15} />
          <Select
            aria-label="Move to folder"
            value={null}
            disabled={busy}
            onChange={move}
            placeholder="Move to..."
            options={[{ value: "", label: "Top of Vault" }, ...allFolders.map((f) => ({ value: f.id, label: f.name }))]}
          />
          <button className="btn secondary sm" onClick={bulkDelete} disabled={busy}>
            <Trash2 size={14} /> Delete
          </button>
            </>
          )}
          <button className="icon-btn" style={{ color: "#fff" }} onClick={() => setSel(new Set())} aria-label="Clear selection">
            <X size={16} />
          </button>
        </div>
      )}
      {empty ? (
        <Nothing inFolder={inFolder} />
      ) : (
        <>
        {docs.length + folders.length >= FILTER_FROM && (
          <input className="file-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by name or type" aria-label="Filter files" />
        )}
        <table className="dtable files-table">
          <thead>
            <tr>
              <th className="check-col">
                <input type="checkbox" aria-label="Select all" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(sorted.map((d) => d.id)))} />
              </th>
              {COLUMNS.map((c) => (
                <th key={c.key} className={c.num ? "num" : ""} aria-sort={sort === c.key ? (asc ? "ascending" : "descending") : "none"}>
                  <button type="button" className="th-sort" onClick={() => sortBy(c.key)}>
                    {c.label} {sort === c.key && <ArrowUp size={13} style={{ transform: asc ? "" : "rotate(180deg)" }} />}
                  </button>
                </th>
              ))}
              <th style={{ width: 100 }}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedFolders.map((f) => (
              <tr key={f.id} className="link" onClick={() => router.push(`/vault/${vaultId}?folder=${f.id}`)}>
                <td />
                <td>
                  <div className="name">
                    <FolderIcon />
                    {renaming?.id === f.id ? renameForm : <span>{f.name}</span>}
                  </div>
                </td>
                <td className="dim">Folder</td>
                <td className="num">{f.files} {f.files === 1 ? "file" : "files"}</td>
                <td className="num" />
                <td className="dim">{when(f.created_at)}</td>
                <td className="num" onClick={(e) => e.stopPropagation()}>
                  {!readOnly && (
                    <>
                      <button className="icon-btn" aria-label={`Rename folder ${f.name}`} title="Rename" onClick={() => setRenaming({ id: f.id, name: f.name, folder: true })}>
                        <PenLine size={15} />
                      </button>
                      <button className="icon-btn" aria-label={`Delete folder ${f.name}`} title="Delete" onClick={() => deleteFolder(f)}>
                        <Trash2 size={15} />
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {sorted.map((d) => (
              <tr key={d.id} className={sel.has(d.id) ? "selected" : ""}>
                <td>
                  <input type="checkbox" aria-label={`Select ${d.filename}`} checked={sel.has(d.id)} onChange={(e) => pick(d.id, (e.nativeEvent as MouseEvent).shiftKey)} />
                </td>
                <td style={{ maxWidth: 420 }}>
                  <div className="name">
                    <FileIcon name={d.filename} />
                    {renaming?.id === d.id ? (
                      renameForm
                    ) : d.status === "ready" ? (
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
                        <Copy size={11} aria-hidden /> <span className="sr-only">Near copy of</span> <span>{d.duplicate_name}</span>
                      </span>
                    )}
                    {d.parent_name && (
                      <span className="file-tag" data-testid="attached-to" title={`Attached to the email ${d.parent_name}`}>
                        <Paperclip size={11} aria-hidden /> <span className="sr-only">Attached to</span> <span>{d.parent_name}</span>
                      </span>
                    )}
                    {(d.attachments ?? 0) > 0 && (
                      <span className="file-tag" data-testid="attachment-count" title={d.attachments === 1 ? "1 attachment" : `${d.attachments} attachments`}>
                        <Paperclip size={11} aria-hidden /> {d.attachments} <span className="sr-only">{d.attachments === 1 ? "attachment" : "attachments"}</span>
                      </span>
                    )}
                  </div>
                  {d.error && (
                    <div className={`small file-problem ${d.status === "failed" ? "failed" : ""}`} title={d.error}>
                      <TriangleAlert size={13} aria-hidden /> <span>{d.error}</span>
                    </div>
                  )}
                </td>
                <td>
                  {d.status === "failed" ? null : d.status === "ready" ? (
                    <span className="pill">
                      <span className="dot" style={{ background: docTypeColor(d.doc_type) }} />
                      {d.doc_type || "Other"}
                    </span>
                  ) : (
                    <span className="pill amber">Processing</span>
                  )}
                </td>
                <td className="num">{d.page_count || ""}</td>
                <td className="num">{size(d.size_bytes)}</td>
                <td className="dim">{when(d.created_at)}</td>
                <td className="num">
                  <span className="row" style={{ gap: 2, justifyContent: "flex-end", flexWrap: "nowrap" }} onClick={(e) => e.stopPropagation()}>
                    {!readOnly && (
                      <button className="icon-btn" aria-label={`Rename ${d.filename}`} title="Rename" onClick={() => setRenaming({ id: d.id, name: d.filename, folder: false })}>
                        <PenLine size={15} />
                      </button>
                    )}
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
        {words && !sorted.length && !sortedFolders.length && <p className="muted small">No file matches “{filter.trim()}”.</p>}
        </>
      )}
    </div>
  );
}

const UPLOAD_HINT = "Drop files or folders here, or use Upload. PDF, DOCX, XLSX, PPTX, TXT, MD, EML and MSG up to 200 MB each, or a ZIP up to 5 GB.";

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
