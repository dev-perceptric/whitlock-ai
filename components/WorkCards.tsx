"use client";

import { useState } from "react";
import { BookCheck, PenLine } from "lucide-react";
import { api } from "@/lib/client";
import type { Card } from "@/lib/chat-answer";
import { StatusPill } from "./Playbooks";
import { EditDiff, NotPlaced, outEdit, RedlineOut, TakeOrLeave } from "./RedlineOut";

type OpenFile = (f: { id: string; name: string; vaultId: string }, quote?: string) => void;
type Of<K extends Card["kind"]> = Extract<Card, { kind: K }>;

/** Work on files done while answering: playbook checks and suggested edits. */
export function WorkCards({ cards, readOnly, onOpen }: { cards: Card[]; readOnly: boolean; onOpen: OpenFile }) {
  return cards.map((c, i) => (c.kind === "edits" ? <EditsCard key={i} card={c} readOnly={readOnly} onOpen={onOpen} /> : <PlaybookCard key={i} card={c} readOnly={readOnly} onOpen={onOpen} />));
}

function Head({ icon: Icon, title, card, onOpen }: { icon: typeof PenLine; title: string; card: Card; onOpen: OpenFile }) {
  return (
    <div className="work-head">
      <Icon size={16} />
      <b>{title}</b>
      <button type="button" className="link ellipsis" onClick={() => onOpen({ id: card.documentId, name: card.filename, vaultId: card.vaultId })}>
        {card.filename}
      </button>
    </div>
  );
}

function EditsCard({ card, readOnly, onOpen }: { card: Of<"edits">; readOnly: boolean; onOpen: OpenFile }) {
  const [on, setOn] = useState<boolean[]>(() => card.edits.map(() => true));
  const chosen = card.edits.filter((_, i) => on[i]).map(outEdit);
  return (
    <section className="work-card" data-testid="edits-card">
      <Head icon={PenLine} title="Suggested edits" card={card} onOpen={onOpen} />
      <div className="edit-list">
        {card.edits.map((e, i) => (
          <div key={i} className={`edit-item ${on[i] ? "on" : ""}`}>
            <div className="edit-head">
              <button type="button" className="link small" onClick={() => onOpen({ id: card.documentId, name: card.filename, vaultId: card.vaultId }, e.find)}>
                Edit {i + 1}
              </button>
              <span className="spacer" />
              {!readOnly && <TakeOrLeave on={on[i]} set={(v) => setOn((a) => a.map((x, j) => (j === i ? v : x)))} />}
            </div>
            <EditDiff find={e.find} replace={e.replace} />
            {e.reason && <div className="edit-reason">{e.reason}</div>}
          </div>
        ))}
      </div>
      {!readOnly && <RedlineOut {...card} canEdit chosen={chosen} count={`${chosen.length} of ${card.edits.length} accepted`} />}
    </section>
  );
}

const NEEDS_LOOK = ["fails", "missing", "unchecked"];

function PlaybookCard({ card, readOnly, onOpen }: { card: Of<"playbook">; readOnly: boolean; onOpen: OpenFile }) {
  const [on, setOn] = useState<boolean[]>(() => card.results.map((r) => !!r.edit?.found && !r.usuallySkipped));
  const [all, setAll] = useState(false);
  const rows = card.results.map((r, i) => ({ r, i }));
  const first = rows.filter(({ r }) => NEEDS_LOOK.includes(r.status) || r.edit);
  const fine = rows.length - first.length;
  const shown = all ? rows : first;
  const fixes = rows.filter(({ r }) => r.edit?.found);
  const chosen = fixes.filter(({ i }) => on[i]).map(({ r }) => outEdit(r.edit!));

  /** Counting which fixes the firm uses is best effort. The Word file matters more. */
  const count = async () => {
    const choices = fixes.filter(({ r }) => r.ruleId).map(({ r, i }) => ({ ruleId: r.ruleId, accepted: on[i] }));
    await api(`/api/playbooks/${card.playbookId}/choices`, { body: { documentId: card.documentId, choices } }).catch(() => undefined);
  };

  return (
    <section className="work-card" data-testid="playbook-card">
      <Head icon={BookCheck} title={card.playbook} card={card} onOpen={onOpen} />
      {card.unread && <p className="small">{card.unread}</p>}
      {!first.length && <p className="small">Every rule is fine.</p>}
      <div className="edit-list">
        {shown.map(({ r, i }) => (
          <div key={i} className={`edit-item ${on[i] ? "on" : ""}`}>
            <div className="edit-head">
              <StatusPill status={r.status} />
              <strong>{r.clause}</strong>
              {r.usuallySkipped && <span className="pill">Usually skipped</span>}
              <span className="spacer" />
              {r.edit?.found && !readOnly && <TakeOrLeave on={on[i]} set={(v) => setOn((a) => a.map((x, j) => (j === i ? v : x)))} words={["Fix", "Leave"]} />}
              {r.edit && !r.edit.found && <NotPlaced why={r.edit.why} />}
            </div>
            {r.quote && <div className="pb-quote">“{r.quote}”</div>}
            <div className="small">{r.reason}</div>
            {r.edit && <EditDiff find={r.edit.find} replace={r.edit.replace} />}
          </div>
        ))}
      </div>
      {fine > 0 && (
        <button type="button" className="link small space-top" onClick={() => setAll((x) => !x)} aria-expanded={all}>
          {all ? "Show only what needs a look" : `Show ${fine} more ${fine === 1 ? "rule that is" : "rules that are"} fine`}
        </button>
      )}
      {!readOnly && fixes.length > 0 && <RedlineOut {...card} canEdit chosen={chosen} count={`${chosen.length} of ${fixes.length} fixes picked`} saveLabel="Save fixes to Vault" onOut={count} />}
    </section>
  );
}
