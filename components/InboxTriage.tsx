"use client";

import Link from "next/link";
import { useState } from "react";
import { Briefcase, CalendarClock, Check, ExternalLink, Mail, RefreshCw, RotateCcw } from "lucide-react";
import { api } from "@/lib/client";
import { EmptyState } from "./EmptyState";
import { useAction } from "./Matters";

export type InboxRow = {
  id: string;
  subject: string;
  sender: string;
  received_at: string;
  web_link: string;
  matter_id: string | null;
  matter: string | null;
  action: string;
  due_on: string | null;
  done: boolean;
};

type Group = { key: string; matter: string | null; matterId: string | null; items: InboxRow[] };

function groups(items: InboxRow[]): Group[] {
  const keys = Array.from(new Set(items.map((i) => i.matter_id ?? "")));
  return keys
    .map((k) => {
      const list = items.filter((i) => (i.matter_id ?? "") === k);
      return { key: k || "none", matter: list[0].matter, matterId: list[0].matter_id, items: list };
    })
    .sort((a, b) => Number(!a.matterId) - Number(!b.matterId) || (a.matter ?? "").localeCompare(b.matter ?? ""));
}

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function Item({ i, onDone }: { i: InboxRow; onDone: (id: string, done: boolean) => void }) {
  return (
    <li className={`inbox-item${i.done ? " done" : ""}`} data-testid="inbox-item">
      <div className="inbox-main">
        <b>{i.action}</b>
        <span className="small muted">
          {i.sender} · {i.subject}
          {i.due_on && (
            <>
              {" "}
              <span className="pill amber">
                <CalendarClock size={12} aria-hidden /> Due {day(i.due_on)}
              </span>
            </>
          )}
        </span>
      </div>
      <div className="inbox-actions">
        {i.web_link && (
          <a className="btn ghost sm" href={i.web_link} target="_blank" rel="noreferrer" title="Open in Outlook">
            <ExternalLink size={14} />
          </a>
        )}
        <button className="btn ghost sm" onClick={() => onDone(i.id, !i.done)} data-testid="inbox-done">
          {i.done ? <RotateCcw size={14} /> : <Check size={14} />} {i.done ? "Undo" : "Done"}
        </button>
      </div>
    </li>
  );
}

/** Emails that need action, grouped by matter. */
export function InboxTriage({ initial, connected, problem: firstProblem }: { initial: InboxRow[]; connected: boolean; problem: string | null }) {
  const [items, setItems] = useState(initial);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState(firstProblem);
  const { busy, error, run } = useAction();

  const check = () =>
    run(async () => {
      const r = await api<{ added: number; items: InboxRow[]; problem: string | null }>("/api/inbox/check", { body: {} });
      setItems(r.items);
      setProblem(r.problem);
      const none = r.problem ? "" : "No new email needs action.";
      setNote(r.added ? `${r.added} new email${r.added === 1 ? "" : "s"} need${r.added === 1 ? "s" : ""} action.` : none);
    });

  const setDone = (id: string, done: boolean) =>
    run(async () => {
      await api(`/api/inbox/${id}`, { method: "PATCH", body: { done } });
      setItems((list) => list.map((x) => (x.id === id ? { ...x, done } : x)));
    });

  if (!connected) {
    return (
      <div data-testid="inbox-connect">
        <EmptyState
          figure="mailbox"
          title="Your email isn't connected yet"
          action={
            <Link className="btn" href="/settings#connections">
              Connect Microsoft 365
            </Link>
          }
        >
          Whitlock can read your new Microsoft 365 email each day, sort what needs action by matter, and add the deadlines to Key dates.
        </EmptyState>
      </div>
    );
  }
  const open = items.filter((i) => !i.done).length;
  const checkNow = (
    <button className={items.length ? "btn secondary" : "btn"} onClick={check} disabled={busy} data-testid="inbox-check">
      <RefreshCw size={14} /> {busy ? "Reading..." : "Check now"}
    </button>
  );
  return (
    <div data-testid="inbox-triage">
      {problem && (
        <div className="alert warn">
          {problem} <Link href="/settings#connections">Open settings</Link>
        </div>
      )}
      {error && <div className="alert error">{error}</div>}
      {items.length > 0 && (
        <div className="row lib-bar">
          <span className="lib-hint" data-testid="inbox-count">
            {open} need{open === 1 ? "s" : ""} action
          </span>
          <span className="spacer" />
          {checkNow}
        </div>
      )}
      {note && <p className="small muted">{note}</p>}
      {!items.length && (
        <EmptyState figure="inbox" title={problem ? "Your inbox wasn't read" : "Nothing needs action"} action={checkNow}>
          Whitlock reads your new email once a day.
        </EmptyState>
      )}
      {groups(items).map((g) => (
        <div key={g.key} className="card" data-testid="inbox-group">
          <h2>
            {g.matterId ? <Briefcase size={16} aria-hidden /> : <Mail size={16} aria-hidden />}
            {g.matterId ? <Link href={`/matters/${g.matterId}`}>{g.matter}</Link> : "No matter"}
          </h2>
          <ul className="inbox-list">
            {g.items.map((i) => (
              <Item key={i.id} i={i} onDone={setDone} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
