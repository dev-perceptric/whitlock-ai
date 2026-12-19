"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AtSign, Check, MessageSquare, Pencil, RotateCcw, Sparkles, X } from "lucide-react";
import { api } from "@/lib/client";
import { initials } from "@/lib/initials";

// Team parts of a review table: progress by person, row assignment, cell edits,
// comments with @mentions, and "Ask about this table".

export type Member = { id: string; name: string; email: string };
export type Assignment = { document_id: string; user_id: string };
export type TeamComment = {
  id: string;
  column_id: string | null;
  document_id: string;
  user_id: string | null;
  author: string | null;
  body: string;
  mentions: string[];
  resolved_at: string | Date | null;
  created_at: string | Date;
};
type RowStatus = "verified" | "flagged" | undefined;

const PERCENT = 100;
const PAIR = 2;

/** A bar of verified, flagged and open rows, and how many each reviewer has left. */
export function TeamProgress({ docIds, marks, assignments, team }: { docIds: string[]; marks: Map<string, RowStatus>; assignments: Assignment[]; team: Member[] }) {
  const total = docIds.length || 1;
  const verified = docIds.filter((d) => marks.get(d) === "verified").length;
  const flagged = docIds.filter((d) => marks.get(d) === "flagged").length;
  const open = docIds.length - verified - flagged;
  const byPerson = team
    .map((m) => {
      const mine = assignments.filter((a) => a.user_id === m.id).map((a) => a.document_id);
      return { m, total: mine.length, left: mine.filter((d) => !marks.get(d)).length };
    })
    .filter((x) => x.total > 0);
  return (
    <div className="rt-progress" data-testid="rt-progress">
      <div className="bar" aria-label={`${verified} verified, ${flagged} flagged, ${open} open`}>
        <span className="v" style={{ width: `${(verified / total) * PERCENT}%` }} />
        <span className="f" style={{ width: `${(flagged / total) * PERCENT}%` }} />
      </div>
      <span className="small muted">
        {verified} verified · {flagged} flagged · {open} open
      </span>
      {byPerson.map(({ m, total: n, left }) => (
        <span key={m.id} className="chip" title={m.name} data-testid="rt-person">
          <span className="avatar light mini">{initials(m.name)}</span>
          {left === 0 ? `${m.name.split(" ")[0]} done` : `${m.name.split(" ")[0]} ${left} of ${n} left`}
        </span>
      ))}
    </div>
  );
}

/** Who reviews this row. */
export function AssignSelect({ tableId, docId, filename, value, team, onError }: { tableId: string; docId: string; filename: string; value: string; team: Member[]; onError: (m: string) => void }) {
  const router = useRouter();
  async function change(userId: string) {
    try {
      await api(`/api/review-tables/${tableId}/assign`, { body: { documentId: docId, userId: userId || null } });
      router.refresh();
    } catch (err) {
      onError((err as Error).message);
    }
  }
  return (
    <select className="assign" aria-label={`Assign ${filename}`} value={value} onChange={(e) => change(e.target.value)} onClick={(e) => e.stopPropagation()} title="Reviewer">
      <option value="">No reviewer</option>
      {team.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );
}

const when = (d: string | Date) => new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Edit the answer by hand, see the AI answer, and talk about the cell. */
export function CellTeamPanel({
  tableId,
  columnId,
  docId,
  answer,
  manual,
  aiAnswer,
  editor,
  canEdit,
  comments,
  team,
  me,
}: {
  tableId: string;
  columnId: string;
  docId: string;
  answer: string;
  manual: boolean;
  aiAnswer: string;
  editor: string | null;
  canEdit: boolean;
  comments: TeamComment[];
  team: Member[];
  me: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(answer);
  const [body, setBody] = useState("");
  const [mentions, setMentions] = useState<string[]>([]);
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState("");
  const [showResolved, setShowResolved] = useState(false);
  const byId = new Map(team.map((m) => [m.id, m]));
  const open = comments.filter((c) => !c.resolved_at);
  const done = comments.filter((c) => c.resolved_at);

  async function call(fn: () => Promise<unknown>) {
    setError("");
    try {
      await fn();
      router.refresh();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    }
  }

  async function save() {
    if (await call(() => api(`/api/review-tables/${tableId}/cells`, { method: "PUT", body: { columnId, documentId: docId, answer: draft } }))) setEditing(false);
  }

  async function post(e: React.FormEvent) {
    e.preventDefault();
    const sent = await call(() => api(`/api/review-tables/${tableId}/comments`, { body: { columnId, documentId: docId, body, mentions } }));
    if (!sent) return;
    setBody("");
    setMentions([]);
  }

  function mention(m: Member) {
    setMentions((list) => (list.includes(m.id) ? list : [...list, m.id]));
    setBody((b) => `${b}${b && !b.endsWith(" ") ? " " : ""}@${m.name} `);
    setPicker(false);
  }

  const resolve = (id: string, resolved: boolean) => call(() => api(`/api/review-tables/${tableId}/comments/${id}`, { method: "PATCH", body: { resolved } }));

  return (
    <>
      {error && (
        <div className="sec">
          <div className="alert error" style={{ margin: 0 }}>
            {error}
          </div>
        </div>
      )}
      {canEdit && (
        <div className="sec" data-testid="cell-edit">
          {editing ? (
            <>
              <textarea aria-label="Your answer" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={4000} className="cell-draft" autoFocus />
              <div className="row gap-top">
                <span className="spacer" />
                <button className="btn secondary sm" onClick={() => setEditing(false)}>
                  Cancel
                </button>
                <button className="btn sm" onClick={save} disabled={!draft.trim()} data-testid="cell-save">
                  Save answer
                </button>
              </div>
            </>
          ) : (
            <div className="row">
              <button className="btn secondary sm" onClick={() => { setDraft(answer); setEditing(true); }} data-testid="cell-edit-open">
                <Pencil size={13} /> Edit answer
              </button>
              {manual && (
                <button className="btn secondary sm" onClick={() => call(() => api(`/api/review-tables/${tableId}/cells`, { method: "PUT", body: { columnId, documentId: docId, answer: null } }))} data-testid="cell-restore">
                  <RotateCcw size={13} /> Use AI answer
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {manual && (
        <div className="sec" data-testid="cell-history">
          <div className="lbl">Edited by {editor ?? "a former member"}</div>
          <div className="small muted">
            <Sparkles size={12} /> AI answer: {aiAnswer || "Not found"}
          </div>
        </div>
      )}
      <div className="sec" data-testid="cell-comments">
        <div className="lbl">
          <MessageSquare size={12} /> Comments {open.length > 0 && `· ${open.length}`}
        </div>
        {open.map((c) => (
          <CommentItem key={c.id} c={c} names={byId} me={me} onResolve={() => resolve(c.id, true)} />
        ))}
        {done.length > 0 && (
          <button className="linkish small" onClick={() => setShowResolved((s) => !s)}>
            {showResolved ? "Hide" : "Show"} {done.length} resolved
          </button>
        )}
        {showResolved && done.map((c) => <CommentItem key={c.id} c={c} names={byId} me={me} onReopen={() => resolve(c.id, false)} />)}
        <form onSubmit={post} className="comment-form">
          <textarea aria-label="Comment" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add a comment. Use @ to mention someone." maxLength={4000} />
          <div className="row rel">
            <button type="button" className="icon-btn" aria-label="Mention someone" onClick={() => setPicker((p) => !p)}>
              <AtSign size={15} />
            </button>
            {picker && (
              <div className="menu" style={{ bottom: "100%", left: 0, top: "auto" }} data-testid="mention-menu">
                {team
                  .filter((m) => m.id !== me)
                  .map((m) => (
                    <button type="button" key={m.id} className="menu-item" onClick={() => mention(m)}>
                      <span className="avatar light mini">{initials(m.name)}</span> {m.name}
                    </button>
                  ))}
                {team.every((m) => m.id === me) && <div className="menu-label">No one else can see this Vault.</div>}
              </div>
            )}
            <span className="spacer" />
            <button className="btn sm" type="submit" disabled={!body.trim()} data-testid="comment-post">
              Comment
            </button>
          </div>
        </form>
      </div>
    </>
  );
}

function CommentItem({ c, names, me, onResolve, onReopen }: { c: TeamComment; names: Map<string, Member>; me: string; onResolve?: () => void; onReopen?: () => void }) {
  const tagged = c.mentions.map((id) => names.get(id)?.name).filter(Boolean);
  return (
    <div className={`comment ${c.resolved_at ? "resolved" : ""}`} data-testid="comment">
      <div className="row tight">
        <span className="avatar light mini">{initials(c.author ?? "?")}</span>
        <b>{c.user_id === me ? "You" : (c.author ?? "Former member")}</b>
        <span className="small muted">{when(c.created_at)}</span>
        <span className="spacer" />
        {onResolve && (
          <button className="icon-btn" aria-label="Resolve comment" title="Resolve" onClick={onResolve}>
            <Check size={14} />
          </button>
        )}
        {onReopen && (
          <button className="icon-btn" aria-label="Reopen comment" title="Reopen" onClick={onReopen}>
            <RotateCcw size={13} />
          </button>
        )}
      </div>
      <div className="body">{c.body}</div>
      {tagged.length > 0 && <div className="small muted">Mentioned {tagged.join(", ")}</div>}
    </div>
  );
}

type CellSource = { n: number; columnId: string; documentId: string; label: string; filename: string; answer: string };

/** Ask a question about the whole table. Cited cells open in the grid. */
export function AskTable({ tableId, onClose, onOpenCell }: { tableId: string; onClose: () => void; onOpenCell: (col: string, doc: string) => void }) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ answer: string; sources: CellSource[] } | null>(null);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setResult(await api<{ answer: string; sources: CellSource[] }>(`/api/review-tables/${tableId}/ask`, { body: { question } }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const byN = new Map((result?.sources ?? []).map((s) => [s.n, s]));
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="modal wide" role="dialog" aria-label="Ask about this table" onMouseDown={(e) => e.stopPropagation()}>
        <div className="row">
          <h3 style={{ margin: 0 }}>Ask about this table</h3>
          <span className="spacer" />
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <p className="small muted">Whitlock answers from the filled cells and cites each one. Click a citation to open that cell.</p>
        <form onSubmit={ask} className="row">
          <input type="text" aria-label="Question" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Which contracts are governed by Delaware law?" style={{ flex: 1 }} maxLength={2000} autoFocus />
          <button className="btn" type="submit" disabled={busy || !question.trim()} data-testid="ask-run">
            {busy ? "Thinking..." : "Ask"}
          </button>
        </form>
        {error && <div className="alert error">{error}</div>}
        {result && (
          <div className="ask-answer" data-testid="ask-answer">
            {result.answer.split("\n").map((line, i) =>
              isNote(line) ? (
                <p key={i} className="small muted">
                  {line.slice(1, -1)}
                </p>
              ) : (
                <p key={i}>{withCitations(line, byN, (s) => { onOpenCell(s.columnId, s.documentId); onClose(); })}</p>
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** A whole line in _italics_: a note such as the demo mode line. */
const isNote = (line: string) => line.length > PAIR && line.startsWith("_") && line.endsWith("_");

/** Turn "[3]" in a line into a button that opens cell 3. */
function withCitations(line: string, byN: Map<number, CellSource>, open: (s: CellSource) => void) {
  // Splits on citations. Matches "[12]"; rejects "[a]" and "[ 1 ]". Test at https://regex101.com/ with \[(\d+)\]
  const parts = line.split(/\[(\d+)\]/);
  // split() with one capture group puts the captured numbers at odd places.
  const isCite = (i: number) => i % PAIR === 1;
  return parts.map((part, i) => {
    const source = isCite(i) ? byN.get(Number(part)) : undefined;
    if (!isCite(i)) return <span key={i}>{part}</span>;
    if (!source) return <span key={i}>[{part}]</span>;
    return (
      <button key={i} className="cite" title={`${source.filename} · ${source.label}`} onClick={() => open(source)} data-testid="ask-cite">
        {part}
      </button>
    );
  });
}
