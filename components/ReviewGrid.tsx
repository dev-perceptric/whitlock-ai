"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookCheck,
  Calendar,
  CircleCheck,
  DollarSign,
  ExternalLink,
  Flag,
  Hash,
  List,
  MessageSquare,
  MessagesSquare,
  Pencil,
  UserRound,
  Plus,
  Quote,
  Sparkles,
  ToggleLeft,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { api } from "@/lib/client";
import { KIND_LABEL, KINDS, type ColumnKind } from "@/lib/presets";
import { EmptyState } from "./EmptyState";
import { FileIcon } from "./FileIcon";
import { AskTable, AssignSelect, CellTeamPanel, TeamProgress, type Assignment, type Member, type TeamComment } from "./ReviewTeam";
import { confirmBox } from "./Confirm";

type Column = { id: string; label: string; question: string; kind: string };
type Doc = { id: string; filename: string; status: string; doc_type: string };
type Cell = { column_id: string; document_id: string; status: string; answer: string; quote: string; page_no: number | null; found: boolean; note: string; stale?: boolean; manual?: boolean; ai_answer?: string };
type RowMark = { document_id: string; status: "verified" | "flagged" };

const POLL_MS = 2000;

const KIND_ICON: Record<string, typeof Type> = {
  text: Type,
  verbatim: Quote,
  date: Calendar,
  money: DollarSign,
  yes_no: ToggleLeft,
  number: Hash,
  list: List,
  playbook: BookCheck,
};

const PLAYBOOK_STATUS: Record<string, string> = { meets: "green", fallback: "amber", fails: "red", missing: "" };

/** A playbook cell: the status as a colored pill, then the reason. */
function PlaybookAnswer({ text }: { text: string }) {
  const first = text.split(" ")[0] ?? "";
  const word = Array.from(first.toLowerCase()).filter((ch) => ch >= "a" && ch <= "z").join("");
  const known = word in PLAYBOOK_STATUS;
  const rest = known ? text.slice(first.length).trim() : text;
  return (
    <span className="txt" data-testid="playbook-cell" data-status={known ? word : ""}>
      {known && <span className={`pill ${PLAYBOOK_STATUS[word]}`}>{word[0].toUpperCase() + word.slice(1)}</span>} {rest}
    </span>
  );
}

export function ReviewGrid({
  tableId,
  vaultId,
  columns,
  docs,
  cells,
  rows,
  sets,
  me,
  canEdit,
  team,
  assignments,
  comments,
  editors,
  initialOpen,
}: {
  tableId: string;
  me: string;
  canEdit: boolean;
  team: Member[];
  assignments: Assignment[];
  comments: TeamComment[];
  editors: { column_id: string; document_id: string; editor: string | null }[];
  /** From a notification link: the row (and cell) to open. */
  initialOpen: { doc: string; col: string | null } | null;
  /** Column sets from the firm's Library. */
  sets: { id: string; name: string; description: string }[];
  vaultId: string;
  columns: Column[];
  docs: Doc[];
  cells: Cell[];
  rows: RowMark[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState(false);
  const [label, setLabel] = useState("");
  const [question, setQuestion] = useState("");
  const [kind, setKind] = useState<ColumnKind>("text");
  const [open, setOpen] = useState<{ col: string; doc: string } | null>(initialOpen?.col ? { col: initialOpen.col, doc: initialOpen.doc } : null);
  const [filter, setFilter] = useState<"all" | "flagged" | "verified" | "mine">("all");
  const [asking, setAsking] = useState(false);
  const [marks, setMarks] = useState<Map<string, RowMark["status"]>>(new Map(rows.map((r) => [r.document_id, r.status])));
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMarks(new Map(rows.map((r) => [r.document_id, r.status]))), [rows]);

  // Opened from a notification: scroll to the row.
  useEffect(() => {
    if (initialOpen) document.getElementById(`row-${initialOpen.doc}`)?.scrollIntoView({ block: "center" });
  }, [initialOpen]);

  useEffect(() => {
    const f = (e: MouseEvent) => formRef.current && !formRef.current.contains(e.target as Node) && setForm(false);
    window.addEventListener("mousedown", f);
    return () => window.removeEventListener("mousedown", f);
  }, []);

  const cell = new Map(cells.map((c) => [`${c.column_id}:${c.document_id}`, c]));
  const readyDocs = docs.filter((d) => d.status === "ready");
  const empty = readyDocs.length * columns.length - readyDocs.reduce((n, d) => n + columns.filter((c) => { const x = cell.get(`${c.id}:${d.id}`); return !!x && !x.stale; }).length, 0);
  const reviewer = new Map(assignments.map((a) => [a.document_id, a.user_id]));
  const mine = docs.filter((d) => reviewer.get(d.id) === me);
  const shown = docs.filter((d) => filter === "all" || (filter === "mine" ? reviewer.get(d.id) === me : marks.get(d.id) === filter));
  const openNotes = new Map<string, number>();
  comments.filter((c) => !c.resolved_at && c.column_id).forEach((c) => openNotes.set(`${c.column_id}:${c.document_id}`, (openNotes.get(`${c.column_id}:${c.document_id}`) ?? 0) + 1));
  const editorOf = new Map(editors.map((e) => [`${e.column_id}:${e.document_id}`, e.editor]));
  const flagged = docs.filter((d) => marks.get(d.id) === "flagged").length;
  const verified = docs.filter((d) => marks.get(d.id) === "verified").length;

  async function addColumn(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api(`/api/review-tables/${tableId}/columns`, { body: { label, question, kind } });
      setLabel("");
      setQuestion("");
      setKind("text");
      setForm(false);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function addSet(preset: string) {
    setError("");
    try {
      await api(`/api/review-tables/${tableId}/columns`, { body: { preset } });
      setForm(false);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function run() {
    setError("");
    try {
      await api(`/api/review-tables/${tableId}/run`, { body: {} });
      setBusy(true);
      setProgress("Reading files...");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  // While a fill runs in the background, check on it and show new answers as they come in.
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      try {
        const r = await api<{ running: boolean; remaining: number; error: string | null }>(`/api/review-tables/${tableId}/run`);
        if (stop) return;
        if (busy) router.refresh();
        if (r.running) {
          setBusy(true);
          setProgress(`${r.remaining} cells left...`);
          timer = setTimeout(check, POLL_MS);
          return;
        }
        if (!busy) return;
        setBusy(false);
        setProgress("");
        if (r.error) setError(r.error);
      } catch {
        if (!stop && busy) timer = setTimeout(check, POLL_MS);
      }
    };
    check();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [busy, tableId, router]);

  async function removeColumn(id: string) {
    if (!(await confirmBox("Delete this column and its answers?", "Delete"))) return;
    try {
      await api(`/api/review-columns/${id}`, { method: "DELETE" });
      if (open?.col === id) setOpen(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function mark(docId: string, status: "verified" | "flagged") {
    const next = marks.get(docId) === status ? "clear" : status;
    setMarks((m) => {
      const n = new Map(m);
      if (next === "clear") n.delete(docId);
      else n.set(docId, next);
      return n;
    });
    try {
      await api(`/api/review-tables/${tableId}/rows`, { body: { documentId: docId, status: next } });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const openCol = open ? columns.find((c) => c.id === open.col) : null;
  const openDoc = open ? docs.find((d) => d.id === open.doc) : null;
  const openCell = open ? cell.get(`${open.col}:${open.doc}`) : null;

  return (
    <div>
      {error && <div className="alert error">{error}</div>}
      <div className="rt-toolbar">
        <div className="rel" ref={formRef}>
          <button className="btn secondary" onClick={() => setForm((f) => !f)}>
            <Plus size={15} /> Add column
          </button>
          {form && (
            <div className="colform">
              <form onSubmit={addColumn}>
                <div className="field">
                  <label htmlFor="col-label">Column name</label>
                  <input id="col-label" type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Governing law" required maxLength={60} autoFocus autoComplete="off" />
                </div>
                <div className="field">
                  <label htmlFor="col-q">Question to ask each file</label>
                  <textarea id="col-q" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="What law governs this agreement?" required maxLength={1000} style={{ minHeight: 64 }} />
                </div>
                <div className="field">
                  <label>Answer format</label>
                  <div className="kinds">
                    {KINDS.filter((k) => k !== "playbook").map((k) => {
                      const Icon = KIND_ICON[k];
                      return (
                        <button type="button" key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>
                          <Icon size={13} /> {KIND_LABEL[k]}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="row">
                  <span className="spacer" />
                  <button type="button" className="btn secondary sm" onClick={() => setForm(false)}>
                    Cancel
                  </button>
                  <button className="btn sm" type="submit">
                    Add column
                  </button>
                </div>
              </form>
              <div className="menu-sep" style={{ margin: "14px 0 8px" }} />
              <div className="menu-label" style={{ padding: "0 0 6px" }}>
                Or add a column set
              </div>
              <div className="row">
                {sets.length === 0 && <span className="small muted">No column sets in the Library yet.</span>}
                {sets.map((s) => (
                  <button key={s.id} type="button" className="chip" style={{ cursor: "pointer" }} onClick={() => addSet(s.id)} title={s.description}>
                    <Plus size={12} /> {s.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="seg">
          <button className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>
            All {docs.length}
          </button>
          <button className={filter === "flagged" ? "on" : ""} onClick={() => setFilter("flagged")}>
            <Flag size={12} /> Flagged {flagged}
          </button>
          <button className={filter === "verified" ? "on" : ""} onClick={() => setFilter("verified")}>
            <CircleCheck size={12} /> Verified {verified}
          </button>
          <button className={filter === "mine" ? "on" : ""} onClick={() => setFilter("mine")} data-testid="filter-mine">
            <UserRound size={12} /> Assigned to me {mine.length}
          </button>
        </div>
        <span className="spacer" />
        {progress && (
          <span className="step-line">
            <span className="spin" /> {progress}
          </span>
        )}
        <button className="btn secondary" onClick={() => setAsking(true)} disabled={cells.length === 0} data-testid="ask-open">
          <MessagesSquare size={15} /> Ask about this table
        </button>
        <button className="btn" onClick={run} disabled={busy || empty === 0 || columns.length === 0}>
          <Sparkles size={15} />
          {busy ? "Running..." : empty > 0 ? `Fill ${empty} ${empty === 1 ? "cell" : "cells"}` : "All cells filled"}
        </button>
      </div>

      {docs.length > 0 && <TeamProgress docIds={docs.map((d) => d.id)} marks={marks} assignments={assignments} team={team} />}
      {asking && <AskTable tableId={tableId} onClose={() => setAsking(false)} onOpenCell={(col, doc) => { setFilter("all"); setOpen({ col, doc }); setTimeout(() => document.getElementById(`row-${doc}`)?.scrollIntoView({ block: "center" })); }} />}
      {docs.length === 0 ? (
        <EmptyState figure="files" title="No files in this Vault">
          <Link href={`/vault/${vaultId}`}>Upload files</Link> first, then come back to fill the table.
        </EmptyState>
      ) : (
        <div className={`rt-wrap ${open ? "with-panel" : ""}`}>
          <div className="rt-scroll">
            <table className="rt">
              <thead>
                <tr>
                  <th className="rn">#</th>
                  <th className="docc">
                    <div className="th">Document</div>
                  </th>
                  <th className="revc">
                    <div className="th">Reviewer</div>
                  </th>
                  {columns.map((c) => {
                    const Icon = KIND_ICON[c.kind] ?? Type;
                    return (
                      <th key={c.id}>
                        <div className="th" title={c.question}>
                          <Icon size={14} />
                          <span>{c.label}</span>
                          <span className="spacer" />
                          <button className="icon-btn" style={{ width: 24, height: 24 }} aria-label={`Delete column ${c.label}`} onClick={() => removeColumn(c.id)}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </th>
                    );
                  })}
                  {columns.length === 0 && (
                    <th>
                      <div className="th muted" style={{ fontWeight: 400 }}>
                        Add a column to start
                      </div>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {shown.map((d) => {
                  const m = marks.get(d.id);
                  return (
                    <tr key={d.id} id={`row-${d.id}`} className={`${m ?? ""} ${initialOpen?.doc === d.id ? "pinged" : ""}`}>
                      <td className="rn">
                        {m === "verified" ? <CircleCheck size={15} /> : m === "flagged" ? <Flag size={14} color="#d4a017" fill="#f6d56a" /> : docs.indexOf(d) + 1}
                      </td>
                      <td className="docc">
                        <div className="in">
                          <FileIcon name={d.filename} />
                          <Link href={`/vault/${vaultId}/documents/${d.id}`} title={d.filename}>
                            {d.filename}
                          </Link>
                          <span className={`row-acts ${m ? "show" : ""}`}>
                            <button className={`icon-btn ${m === "verified" ? "on" : ""}`} style={{ width: 24, height: 24 }} title="Mark verified" aria-label={`Verify ${d.filename}`} onClick={() => mark(d.id, "verified")}>
                              <CircleCheck size={14} />
                            </button>
                            <button className={`icon-btn ${m === "flagged" ? "on" : ""}`} style={{ width: 24, height: 24 }} title="Flag" aria-label={`Flag ${d.filename}`} onClick={() => mark(d.id, "flagged")}>
                              <Flag size={13} />
                            </button>
                          </span>
                        </div>
                      </td>
                      <td className="revc">
                        {canEdit ? (
                          <AssignSelect tableId={tableId} docId={d.id} filename={d.filename} value={reviewer.get(d.id) ?? ""} team={team} onError={setError} />
                        ) : (
                          <span className="small muted">{team.find((t) => t.id === reviewer.get(d.id))?.name ?? ""}</span>
                        )}
                      </td>
                      {columns.map((c) => {
                        const v = cell.get(`${c.id}:${d.id}`);
                        const isOn = open?.col === c.id && open.doc === d.id;
                        return (
                          <td key={c.id}>
                            <div className={`cell ${isOn ? "on" : ""} ${v?.stale ? "stale" : ""}`} onClick={() => setOpen(isOn ? null : { col: c.id, doc: d.id })} data-testid="cell">
                              {d.status !== "ready" ? (
                                <span className="none">{d.status === "failed" ? "File failed" : "Processing..."}</span>
                              ) : !v ? (
                                <span className="none">{busy ? "..." : "—"}</span>
                              ) : v.status === "error" ? (
                                <span className="err">Error</span>
                              ) : c.kind === "playbook" ? (
                                <PlaybookAnswer text={v.found ? v.answer : "Missing"} />
                              ) : !v.found ? (
                                <span className="none">Not found</span>
                              ) : (
                                <span className="txt">{v.answer}</span>
                              )}
                              {v?.note && !v.note.startsWith("Demo mode") && <AlertTriangle size={13} className="warn" />}
                              {v?.stale && <span className="stale-tag">Out of date — rerun</span>}
                              {v?.manual && <Pencil size={12} className="cell-mark" aria-label="Edited by hand" />}
                              {(openNotes.get(`${c.id}:${d.id}`) ?? 0) > 0 && (
                                <span className="cell-mark notes" data-testid="cell-notes">
                                  <MessageSquare size={12} /> {openNotes.get(`${c.id}:${d.id}`)}
                                </span>
                              )}
                            </div>
                          </td>
                        );
                      })}
                      {columns.length === 0 && <td />}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {open && openCol && openDoc && (
            <aside className="rt-panel">
              <div className="sec row" style={{ flexWrap: "nowrap" }}>
                <FileIcon name={openDoc.filename} />
                <b className="ellipsis" style={{ flex: 1, fontWeight: 500 }}>
                  {openDoc.filename}
                </b>
                <button className="icon-btn" onClick={() => setOpen(null)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>
              <div className="sec">
                <div className="lbl">{openCol.label}</div>
                <div className="small muted" style={{ marginBottom: 10 }}>
                  {openCol.question}
                </div>
                <div style={{ fontSize: 15 }}>
                  {!openCell ? <span className="muted">Not filled yet.</span> : !openCell.found ? <span className="muted">Not found in this document.</span> : openCell.answer}
                </div>
              </div>
              <CellTeamPanel
                key={`${openCol.id}:${openDoc.id}:${openCell?.answer ?? ""}`}
                tableId={tableId}
                columnId={openCol.id}
                docId={openDoc.id}
                answer={openCell?.found ? openCell.answer : ""}
                manual={!!openCell?.manual}
                aiAnswer={openCell?.ai_answer ?? ""}
                editor={editorOf.get(`${openCol.id}:${openDoc.id}`) ?? null}
                canEdit={canEdit}
                comments={comments.filter((c) => c.column_id === openCol.id && c.document_id === openDoc.id)}
                team={team}
                me={me}
              />
              {openCell?.quote && (
                <div className="sec">
                  <div className="lbl">Source{openCell.page_no ? ` · page ${openCell.page_no}` : ""}</div>
                  <div className="quote">“{openCell.quote}”</div>
                  {openCell.page_no && (
                    <Link
                      className="btn secondary sm"
                      style={{ marginTop: 12 }}
                      href={`/vault/${vaultId}/documents/${openDoc.id}?page=${openCell.page_no}&q=${encodeURIComponent(openCell.quote.slice(0, 500))}#page-${openCell.page_no}`}
                    >
                      <ExternalLink size={13} /> Open in document
                    </Link>
                  )}
                </div>
              )}
              {openCell?.note && openCell.note !== "Demo mode" && (
                <div className="sec">
                  <div className="alert warn" style={{ margin: 0 }}>
                    {openCell.note}
                  </div>
                </div>
              )}
              <div className="sec row" style={{ borderBottom: 0 }}>
                <button className={`btn sm ${marks.get(openDoc.id) === "verified" ? "" : "secondary"}`} onClick={() => mark(openDoc.id, "verified")}>
                  <CircleCheck size={14} /> {marks.get(openDoc.id) === "verified" ? "Verified" : "Mark row verified"}
                </button>
                <button className={`btn sm ${marks.get(openDoc.id) === "flagged" ? "" : "secondary"}`} onClick={() => mark(openDoc.id, "flagged")}>
                  <Flag size={13} /> {marks.get(openDoc.id) === "flagged" ? "Flagged" : "Flag"}
                </button>
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
