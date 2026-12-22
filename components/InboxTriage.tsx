"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, ExternalLink, RefreshCw, RotateCcw } from "lucide-react";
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
              <span className="pill amber">Due {day(i.due_on)}</span>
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
export function InboxTriage({ initial, connected, problem }: { initial: InboxRow[]; connected: boolean; problem: string | null }) {
  const [items, setItems] = useState(initial);
  const [note, setNote] = useState("");
  const { busy, error, run } = useAction();

  const check = () =>
    run(async () => {
      const r = await api<{ added: number; items: InboxRow[] }>("/api/inbox/check", { body: {} });
      setItems(r.items);
      setNote(r.added ? `${r.added} new email${r.added === 1 ? "" : "s"} need${r.added === 1 ? "s" : ""} action.` : "No new email needs action.");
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
        />
      </div>
    );
  }
  const open = items.filter((i) => !i.done).length;
  return (
    <div data-testid="inbox-triage">
      {problem && (
        <div className="alert warn">
          {problem} <Link href="/settings#connections">Open settings</Link>
        </div>
      )}
      {error && <div className="alert error">{error}</div>}
      <div className="title-row">
        <span className="muted small" data-testid="inbox-count">
          {open} need{open === 1 ? "s" : ""} action
        </span>
        <button className="btn secondary" onClick={check} disabled={busy} data-testid="inbox-check">
          <RefreshCw size={14} /> {busy ? "Reading..." : "Check now"}
        </button>
      </div>
      {note && <p className="small muted">{note}</p>}
      {!items.length && (
        <EmptyState figure="inbox" title="Nothing needs action">
          Whitlock reads your new email once a day.
        </EmptyState>
      )}
      {groups(items).map((g) => (
        <div key={g.key} className="card" data-testid="inbox-group">
          <h2>{g.matterId ? <Link href={`/matters/${g.matterId}`}>{g.matter}</Link> : "No matter"}</h2>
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

/** Deadlines from email, for the Key dates page. */
export function EmailDeadlines({ items }: { items: InboxRow[] }) {
  if (!items.length)
    return (
      <div className="card" data-testid="email-deadlines">
        <EmptyState
          figure="mail"
          title="From your email"
          action={
            <Link className="btn secondary" href="/inbox">
              Open inbox
            </Link>
          }
        >
          Deadlines Whitlock finds in your Microsoft 365 email show up here.
        </EmptyState>
      </div>
    );
  return (
    <div className="card" data-testid="email-deadlines">
      <h2>From your email</h2>
      <table className="dtable dates-table">
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td className="nowrap">{day(i.due_on ?? "")}</td>
              <td>
                <b>{i.action}</b>
                <div className="small muted">
                  {i.sender} · {i.subject}
                  {i.matter && ` · ${i.matter}`}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Link className="small" href="/inbox">
        Open inbox triage
      </Link>
    </div>
  );
}
