"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AtSign, Check, MessageSquare, Pencil, RotateCcw, Sparkles } from "lucide-react";
import { api } from "@/lib/client";
import { initials } from "@/lib/initials";
import { matchPeople, mentionedIn, typedMention } from "@/lib/mentions";
import { Select } from "./Select";
import { Panel } from "./Wizard";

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
  // Nothing to show until someone checks a row or is given one.
  if (open === docIds.length && !byPerson.length) return null;
  return (
    <div className="rt-progress" data-testid="rt-progress">
      <div className="bar" aria-label={`${verified} verified, ${flagged} flagged, ${open} open`}>
        <span className="v" style={{ width: `${(verified / total) * PERCENT}%` }} />
        <span className="f" style={{ width: `${(flagged / total) * PERCENT}%` }} />
      </div>
      <span className="small muted">
        {docIds.length - open} of {docIds.length} checked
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
    <Select
      className="assign"
      aria-label={`Assign ${filename}`}
      value={value}
      onChange={change}
      onClick={(e) => e.stopPropagation()}
      title="Reviewer"
      options={[{ value: "", label: "No reviewer" }, ...team.map((m) => ({ value: m.id, label: m.name }))]}
    />
  );
}

const when = (d: string | Date) => new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** What someone typed about a cell and has not sent: the comment, who they picked, and the answer being edited. */
export type CellDraft = { body: string; picked: string[]; answer: string | null };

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
  drafts,
}: {
  tableId: string;
  /** Kept by the grid, so unsent text survives opening another cell. */
  drafts: Map<string, CellDraft>;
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
  const draftKey = `${columnId}:${docId}`;
  const [kept] = useState(() => drafts.get(draftKey));
  const [editing, setEditing] = useState(typeof kept?.answer === "string");
  const [draft, setDraft] = useState(kept?.answer ?? answer);
  const [body, setBody] = useState(kept?.body ?? "");
  const [picked, setPicked] = useState<string[]>(kept?.picked ?? []);
  const [picker, setPicker] = useState(false);
  const [posting, setPosting] = useState(false);
  /** Where the @ being typed is, or null. */
  const [typed, setTyped] = useState<{ start: number; query: string } | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const others = team.filter((m) => m.id !== me);
  const people = typed ? matchPeople(others, typed.query) : others;
  const menuOpen = picker || (typed !== null && people.length > 0);
  const [error, setError] = useState("");
  const [showResolved, setShowResolved] = useState(false);

  useEffect(() => {
    if (body || editing) drafts.set(draftKey, { body, picked, answer: editing ? draft : null });
    else drafts.delete(draftKey);
  }, [drafts, draftKey, body, picked, editing, draft]);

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
    if (posting) return;
    setPosting(true);
    const sent = await call(() => api(`/api/review-tables/${tableId}/comments`, { body: { columnId, documentId: docId, body, mentions: mentionedIn(body, others, picked) } }));
    setPosting(false);
    if (!sent) return;
    setBody("");
    setPicked([]);
    setTyped(null);
  }

  /** Put the person's name in the comment: over what was typed after the @, or at the end. */
  function mention(m: Member) {
    setPicked((list) => (list.includes(m.id) ? list : [...list, m.id]));
    setBody((b) => (typed ? `${b.slice(0, typed.start)}@${m.name} ${b.slice(typed.start + 1 + typed.query.length)}` : `${b}${b && !b.endsWith(" ") ? " " : ""}@${m.name} `));
    setPicker(false);
    setTyped(null);
    box.current?.focus();
  }

  function commentKeys(e: React.KeyboardEvent) {
    if (!menuOpen) return;
    if (e.key === "Escape") {
      e.preventDefault();
      setPicker(false);
      setTyped(null);
    } else if (e.key === "Enter" && typed?.query) {
      e.preventDefault();
      mention(people[0]);
    }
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
          <textarea
            ref={box}
            aria-label="Comment"
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setTyped(typedMention(e.target.value, e.target.selectionStart));
            }}
            onKeyDown={commentKeys}
            placeholder="Add a comment. Use @ to mention someone." maxLength={4000} />
          <div className="row rel">
            <button type="button" className="icon-btn" aria-label="Mention someone" aria-expanded={menuOpen} onClick={() => { setTyped(null); setPicker((p) => !p); }}>
              <AtSign size={15} />
            </button>
            {menuOpen && (
              <div className="menu" style={{ bottom: "100%", left: 0, top: "auto" }} data-testid="mention-menu">
                {people.map((m) => (
                  <button type="button" key={m.id} className="menu-item" onClick={() => mention(m)}>
                    <span className="avatar light mini">{initials(m.name)}</span> {m.name}
                  </button>
                ))}
                {others.length === 0 && <div className="menu-label">No one else can see this Vault.</div>}
              </div>
            )}
            <span className="spacer" />
            <button className="btn sm" type="submit" disabled={posting || !body.trim()} data-testid="comment-post">
              {posting ? "Sending..." : "Comment"}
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

type TableAnswer = { answer: string; sources: CellSource[]; leftOut: number };

/** Ask a question about the whole table. Cited cells open in the grid. */
export function AskTable({ tableId, onClose, onOpenCell }: { tableId: string; onClose: () => void; onOpenCell: (col: string, doc: string) => void }) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<TableAnswer | null>(null);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setResult(await api<TableAnswer>(`/api/review-tables/${tableId}/ask`, { body: { question } }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const byN = new Map((result?.sources ?? []).map((s) => [s.n, s]));
  return (
    <Panel title="Ask about this table" onClose={onClose} wide>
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
          {result.leftOut > 0 && <div className="alert warn">This table is very large, so {result.leftOut} cells were not read for this answer.</div>}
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
    </Panel>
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
