"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlarmClock,
  Banknote,
  BellRing,
  CalendarCheck,
  CalendarX2,
  Check,
  ClipboardCheck,
  Copy,
  Eye,
  Flag,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  UserCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import { api } from "@/lib/client";
import { deadlineTone, whenText } from "@/lib/deadline-groups";
import { saysDate } from "@/lib/short-text";
import { Drawing } from "./Drawing";
import { EmptyState } from "./EmptyState";
import { FileIcon } from "./FileIcon";
import { useAction } from "./Matters";
import { Select } from "./Select";
import { DateField } from "./DateField";

type Kind = "start" | "end" | "renewal" | "notice" | "payment" | "obligation";
export type Term = {
  id: string;
  document_id: string;
  filename: string;
  vault_id: string;
  kind: Kind;
  label: string;
  value: string;
  due_on: string | null;
  party: string;
  quote: string;
  edited_by: string | null;
};
export type DateRow = Term & {
  vault: string;
  matter_id: string | null;
  matter: string | null;
  done: boolean;
  snoozed_until: string | null;
};
type Hit = {
  id: string;
  ref: string;
  title: string;
  url: string;
  published_on: string;
  affected: {
    document_id: string;
    filename: string;
    vault_id: string;
    reason: string;
  }[];
  affected_total: number;
};
export type Watch = {
  id: string;
  source: "federal_register" | "eurlex";
  topic: string;
  checked_at: string | null;
  last_error: string | null;
  hits: Hit[];
  hits_total: number;
};

const KIND_LABEL: Record<Kind, string> = {
  start: "Start",
  end: "End",
  renewal: "Renewal",
  notice: "Notice",
  payment: "Payment",
  obligation: "Obligation",
};
const KIND_ICON: Record<Kind, LucideIcon> = {
  start: Play,
  end: Flag,
  renewal: RefreshCw,
  notice: BellRing,
  payment: Banknote,
  obligation: ClipboardCheck,
};
const SOURCE_LABEL: Record<Watch["source"], string> = {
  federal_register: "Federal Register",
  eurlex: "EUR-Lex",
};
const SNOOZE_DAYS = 7;
const TOPIC_MIN = 3;
const DAY_MS = 86_400_000;

export const daysUntil = (iso: string) =>
  Math.round(
    (Date.parse(iso) -
      Date.parse(new Date().toISOString().slice(0, "YYYY-MM-DD".length))) /
      DAY_MS,
  );
export const niceDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

/** Turn reading key dates from a Vault's signed contracts on or off. */
export function TrackContracts({ vaultId, on }: { vaultId: string; on: boolean }) {
  const { busy, error, run } = useAction();
  const toggle = () => run(async () => void (await api(`/api/vaults/${vaultId}/terms`, { method: "PUT", body: { on: !on } })));
  return (
    <>
      <button type="button" className="btn secondary" onClick={toggle} disabled={busy} aria-busy={busy} data-testid="track-toggle">
        {on ? <CalendarX2 size={15} /> : <CalendarCheck size={15} />} {on ? "Stop tracking contracts" : "Track signed contracts"}
      </button>
      {error && <span className="small error-text">{error}</span>}
    </>
  );
}

function TermRow({ term, canEdit }: { term: Term; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(term.value);
  const [due, setDue] = useState(term.due_on ?? "");
  const { busy, error, run } = useAction();
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await api(`/api/contract-terms/${term.id}`, {
        method: "PATCH",
        body: { value, due_on: due },
      });
      setEditing(false);
    });
  };
  const Icon = KIND_ICON[term.kind];
  const source = term.edited_by ? "Fixed by a person" : "Read by AI";
  return (
    <tr id={term.id} data-testid="term-row">
      <td>
        <div className="term-name">
          <span title={KIND_LABEL[term.kind]}>
            <Icon size={15} aria-hidden />
            <span className="sr-only">{KIND_LABEL[term.kind]}: </span>
          </span>
          <div>
            {term.label}
            {term.quote && <div className="small muted">&ldquo;{term.quote}&rdquo;</div>}
          </div>
        </div>
      </td>
      <td>
        {editing ? (
          <form className="term-edit" onSubmit={save}>
            <input
              type="text"
              value={value}
              maxLength={300}
              onChange={(e) => setValue(e.target.value)}
              aria-label="Value"
            />
            <DateField value={due} onChange={setDue} aria-label="Date" />
            <button className="btn" type="submit" disabled={busy}>
              Save
            </button>
            <button
              className="btn secondary"
              type="button"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
            {error && <span className="small error-text">{error}</span>}
          </form>
        ) : (
          <>
            {term.due_on && <div data-testid="term-date">{niceDate(term.due_on)}</div>}
            {term.value && !(term.due_on && saysDate(term.value, term.due_on)) && <div className={term.due_on ? "small muted" : ""}>{term.value}</div>}
          </>
        )}
      </td>
      <td className="row-icons">
        <span className="term-source" title={source}>
          {term.edited_by ? <UserCheck size={15} aria-hidden /> : <Sparkles size={15} aria-hidden />}
          <span className="sr-only">{source}</span>
        </span>
        {canEdit && !editing && (
          <button className="icon-btn" onClick={() => setEditing(true)} aria-label={`Fix ${term.label}`} title="Fix" data-testid="term-fix">
            <Pencil size={15} />
          </button>
        )}
      </td>
    </tr>
  );
}

/** Every key date and obligation in a Vault, with the quote it came from. */
export function TermsTable({
  terms,
  canEdit,
}: {
  terms: Term[];
  canEdit: boolean;
}) {
  if (!terms.length)
    return (
      <EmptyState figure="calendar" title="No dates or obligations yet">
        Files are read in the background after tracking is turned on.
      </EmptyState>
    );
  const files = Array.from(new Map(terms.map((t) => [t.document_id, t])).values());
  return (
    <table className="dtable terms-table" data-testid="terms-table">
      {files.map((f) => (
        <tbody key={f.document_id}>
          <tr>
            <th colSpan={3} scope="rowgroup">
              <Link href={`/vault/${f.vault_id}/documents/${f.document_id}`} className="icon-link">
                <FileIcon name={f.filename} /> {f.filename}
              </Link>
            </th>
          </tr>
          {terms
            .filter((t) => t.document_id === f.document_id)
            .map((t) => (
              <TermRow key={`${t.id}:${t.value}:${t.due_on}`} term={t} canEdit={canEdit} />
            ))}
        </tbody>
      ))}
    </table>
  );
}

/** Finish a date, put it off for a week, or open it again. */
export function DateActions({ d }: { d: DateRow }) {
  const { busy, run } = useAction();
  const act = (body: Record<string, unknown>) => run(async () => void (await api(`/api/contract-terms/${d.id}/alert`, { body })));
  if (d.done)
    return (
      <button className="icon-btn" disabled={busy} onClick={() => act({ done: false })} aria-label={`Open ${d.label} again`} title="Open again" data-testid="date-reopen">
        <RotateCcw size={16} />
      </button>
    );
  return (
    <>
      <button className="icon-btn" disabled={busy} onClick={() => act({ snoozeDays: SNOOZE_DAYS })} aria-label={`Snooze ${d.label} for a week`} title="Snooze for a week" data-testid="date-snooze">
        <AlarmClock size={16} />
      </button>
      <button className="icon-btn" disabled={busy} onClick={() => act({ done: true })} aria-label={`Mark ${d.label} as done`} title="Mark as done" data-testid="date-done">
        <Check size={17} />
      </button>
    </>
  );
}

function DateItem({ d }: { d: DateRow }) {
  const left = daysUntil(d.due_on ?? "");
  return (
    <tr data-testid="date-row" className={d.done ? "done" : ""}>
      <td className="date-cell">
        <div>{niceDate(d.due_on ?? "")}</div>
        <span className={`pill ${deadlineTone({ kind: "contract", days_left: left, done: d.done })}`}>{d.done ? "Done" : whenText(left)}</span>
      </td>
      <td>
        <div>{d.label}</div>
        <div className="small dim">
          <Link href={`/vault/${d.vault_id}/terms#${d.id}`}>{d.filename}</Link>
          {d.snoozed_until && !d.done && ` · Snoozed to ${niceDate(d.snoozed_until)}`}
        </div>
      </td>
      <td className="row-icons">
        <DateActions d={d} />
      </td>
    </tr>
  );
}

/** Dates coming up, soonest first. */
export function DatesList({ dates }: { dates: DateRow[] }) {
  return (
    <table className="dtable dates-table" data-testid="dates-list">
      <tbody>
        {dates.map((d) => (
          <DateItem key={d.id} d={d} />
        ))}
      </tbody>
    </table>
  );
}

/** A private calendar link that Outlook, Google Calendar or Apple Calendar can subscribe to. */
export function CalendarLink({ on }: { on: boolean }) {
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const { busy, error, run } = useAction();
  const make = () =>
    run(async () => {
      const r = await api<{ url: string }>("/api/calendar-link", { body: {} });
      setUrl(r.url);
    });
  const remove = () =>
    run(async () => {
      await api("/api/calendar-link", { method: "DELETE" });
      setUrl("");
    });
  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
  };
  return (
    <div className="card drawn-card" data-testid="calendar-card">
      <Drawing figure="phone" />
      <h2>Calendar link</h2>
      <p className="small muted">
        See these dates in Outlook, Google Calendar or Apple Calendar. Anyone with
        the link can see them, so keep it to yourself.
      </p>
      {error && <div className="alert error">{error}</div>}
      {url && (
        <div className="calendar-url">
          <input
            type="text"
            readOnly
            value={url}
            aria-label="Calendar link"
            data-testid="calendar-url"
            onFocus={(e) => e.target.select()}
          />
          <button className="btn secondary" onClick={copy}>
            <Copy size={14} /> {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
      <div className="row-actions">
        <button
          className="btn secondary"
          onClick={make}
          disabled={busy}
          data-testid="calendar-make"
        >
          {on || url ? "Make a new link" : "Make a calendar link"}
        </button>
        {(on || url) && (
          <button className="btn ghost" onClick={remove} disabled={busy}>
            <Trash2 size={14} /> Turn off
          </button>
        )}
      </div>
      {(on || url) && (
        <p className="small dim">
          {url
            ? "Copy it now. It is shown only once."
            : "A link is on. Making a new one stops the old one."}
        </p>
      )}
    </div>
  );
}

/** Topics the firm watches in new rules, and the signed contracts each new rule may touch. */
export function RegWatchCard({ watches }: { watches: Watch[] }) {
  const [topic, setTopic] = useState("");
  const [source, setSource] = useState<Watch["source"]>("federal_register");
  const [note, setNote] = useState("");
  const { busy, error, run } = useAction();
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await api("/api/reg-watches", { body: { topic, source } });
      setTopic("");
    });
  };
  const check = () =>
    run(async () => {
      const r = await api<{ added: number; problems: string[] }>(
        "/api/reg-watches/check",
        { body: {} },
      );
      const found = r.added
        ? `${r.added} new document${r.added === 1 ? "" : "s"} found.`
        : "Nothing new.";
      setNote(
        [r.added || !r.problems.length ? found : "", ...r.problems]
          .filter(Boolean)
          .join(" "),
      );
    });
  const remove = (id: string) =>
    run(
      async () =>
        void (await api(`/api/reg-watches/${id}`, { method: "DELETE" })),
    );
  return (
    <div className="card drawn-card" id="watch" data-testid="watch-card">
      <Drawing figure="court" />
      <div className="card-head">
        <h2>Regulation watch</h2>
        {watches.length > 0 && (
          <button
            className="btn ghost"
            onClick={check}
            disabled={busy}
            data-testid="watch-check"
          >
            <Eye size={14} /> Check now
          </button>
        )}
      </div>
      <p className="small muted">
        Pick a topic, and Whitlock checks for new rules on it every day. It also
        lists the signed contracts each rule may touch.
      </p>
      {error && <div className="alert error">{error}</div>}
      {note && (
        <div className="small" data-testid="watch-note">
          {note}
        </div>
      )}
      <form className="watch-form" onSubmit={add}>
        <input
          type="text"
          value={topic}
          placeholder="e.g. data privacy"
          maxLength={120}
          onChange={(e) => setTopic(e.target.value)}
          aria-label="Topic"
          data-testid="watch-topic"
        />
        <Select
          value={source}
          onChange={setSource}
          aria-label="Source"
          options={[
            { value: "federal_register", label: "Federal Register" },
            { value: "eurlex", label: "EUR-Lex" },
          ]}
        />
        <button
          className="btn"
          type="submit"
          disabled={busy || topic.trim().length < TOPIC_MIN}
          data-testid="watch-add"
        >
          Watch
        </button>
      </form>
      {watches.map((w) => (
        <div className="watch" key={w.id} data-testid="watch">
          <div className="watch-head">
            <strong>{w.topic}</strong>
            <span className="pill">{SOURCE_LABEL[w.source]}</span>
            <span className="small dim">
              {w.checked_at
                ? `Checked ${new Date(w.checked_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                : "Not checked yet"}
            </span>
            <span className="spacer" />
            <button
              className="btn ghost"
              onClick={() => remove(w.id)}
              aria-label={`Stop watching ${w.topic}`}
            >
              <X size={14} />
            </button>
          </div>
          {w.last_error && (
            <div className="alert warn small">{w.last_error}</div>
          )}
          {w.hits_total > w.hits.length && (
            <div className="small dim">
              Showing the newest {w.hits.length} of {w.hits_total} documents.
            </div>
          )}
          {w.hits.map((h) => (
            <div className="watch-hit" key={h.id} data-testid="watch-hit">
              <a href={h.url} target="_blank" rel="noreferrer">
                {h.title}
              </a>
              <span className="small dim">
                {" "}
                · {h.published_on ? niceDate(h.published_on) : h.ref}
              </span>
              {h.affected.length > 0 && (
                <ul className="small" data-testid="watch-affected">
                  {h.affected.map((a) => (
                    <li key={a.document_id}>
                      <Link
                        href={`/vault/${a.vault_id}/documents/${a.document_id}`}
                      >
                        {a.filename}
                      </Link>
                      <span className="muted"> · &ldquo;{a.reason}&rdquo;</span>
                    </li>
                  ))}
                  {h.affected_total > h.affected.length && (
                    <li className="muted">
                      and {h.affected_total - h.affected.length} more
                    </li>
                  )}
                </ul>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
