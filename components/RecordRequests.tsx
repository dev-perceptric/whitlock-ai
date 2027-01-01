"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronRight, Download, Pencil, PenLine, RotateCcw, Send, Trash2, Undo2, X } from "lucide-react";
import { api } from "@/lib/client";
import type { InjuryRecords as Records } from "@/lib/injury";
import { isLate, isWaiting, REQUEST_LABEL, requestFor, waiting, type RequestStatus } from "@/lib/request-items";
import { dueFor, letterParts, SECOND_DAYS } from "@/lib/request-letters";
import type { RecordRequest } from "@/lib/request-store";
import { datedLink, moveDay, showDay, today } from "@/lib/typed-day";
import { confirmBox } from "./Confirm";
import { DateField } from "./DateField";
import { EmptyState } from "./EmptyState";
import { badDate } from "./InjuryFields";
import { EditRequest, FillRequest } from "./RequestWizard";
import { useToday } from "./useToday";
import { Panel, Wizard } from "./Wizard";

const TONE: Record<RequestStatus, string> = { draft: "", sent: "blue", part: "amber", received: "green", refused: "red" };
const LETTER_MAX = 20_000;
const LETTER_ROWS = 24;
const NOTE_MAX = 500;
// A note left for a blank. "[ADD: date of birth]" matches; "[2]" does not.
// https://regex101.com/?flavor=javascript&regex=%28%5C%5BADD%3A%20%5B%5E%5C%5D%5D%2B%5C%5D%29&flags=g&testString=Born%20%5BADD%3A%20date%20of%20birth%5D%20%5B2%5D
const BLANK_RE = /(\[ADD: [^\]]+\])/g;

const isOut = (r: RecordRequest) => r.status === "sent" || r.status === "part";
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Where a request stands, in a word or two. */
function RequestPill({ r }: { r: RecordRequest }) {
  if (isLate(r)) return <span className="pill red">{count(-(r.days_left ?? 0), "day")} late</span>;
  if (isOut(r) && !isWaiting(r)) return <span className="pill">Nothing left to wait for</span>;
  return <span className={`pill ${TONE[r.status]}`}>{REQUEST_LABEL[r.status]}</span>;
}

function summary(r: RecordRequest): string {
  if (r.status === "draft") return "Not sent yet";
  const sent = `Sent ${showDay(r.sent_on ?? "")}`;
  const again = r.second_sent_on ? `, second letter ${showDay(r.second_sent_on)}` : "";
  return `${sent}${again}${isWaiting(r) ? ` · Reply due ${showDay(r.due_on ?? "")}` : ""}`;
}

/** Text with its blanks marked, so nobody sends a letter with one left in. */
function Marked({ text }: { text: string }) {
  return text.split(BLANK_RE).map((part, i) => (part.startsWith("[ADD: ") ? <mark key={i}>{part}</mark> : part));
}

function LetterSheet({ r, second }: { r: RecordRequest; second: boolean }) {
  const { head, body } = letterParts(r, second, today());
  return (
    <article className="letter-sheet" aria-label={second ? "Second letter" : "Letter"} data-testid="request-letter">
      <p>
        <Marked text={head.from.join("\n")} />
      </p>
      <p>{head.date}</p>
      <p>
        <Marked text={head.to.join("\n")} />
      </p>
      <p>
        {head.about.map(([label, value]) => (
          <span key={label} className="letter-about">
            <b>{label}:</b> <Marked text={value} />
          </span>
        ))}
      </p>
      {body.split("\n\n").map((part, i) => (
        <p key={i}>
          <Marked text={part} />
        </p>
      ))}
    </article>
  );
}

function blanks(r: RecordRequest, second: boolean): number {
  const { head, body } = letterParts(r, second, today());
  return [...head.from, ...head.to, ...head.about.map(([, v]) => v), body].join("\n").split("[ADD: ").length - 1;
}

/** Change the wording under the greeting. The top follows the details. */
function LetterEditor({ r, second, busy, onSave, onClose }: { r: RecordRequest; second: boolean; busy: boolean; onSave: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState(() => letterParts(r, second, today()).body);
  const edited = second ? r.second !== null : r.letter !== null;
  return (
    <form
      className="letter-editor"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(text);
      }}
    >
      <div className="field">
        <label htmlFor="request-text">The letter, from the greeting down</label>
        <textarea id="request-text" value={text} onChange={(e) => setText(e.target.value)} rows={LETTER_ROWS} maxLength={LETTER_MAX} data-testid="request-text" />
        <span className="hint">The names, dates and addresses at the top come from the details, so change those there.</span>
      </div>
      <div className="row">
        <button type="submit" className="btn" disabled={busy}>
          {busy ? "Saving..." : "Save the wording"}
        </button>
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        {edited && (
          <button type="button" className="btn ghost" disabled={busy} onClick={() => onSave("")}>
            <RotateCcw size={14} /> Use Whitlock&apos;s wording
          </button>
        )}
      </div>
    </form>
  );
}

type Act = (body: Record<string, unknown>, after?: () => void) => void;
type Step = "sent" | "second_sent" | "due" | "refused";
type StepProps = { r: RecordRequest; act: Act; busy: boolean; error: string; onClose: () => void };

/** When a letter went out, and when to expect an answer. */
function SentStep({ r, act, busy, error, onClose, second }: StepProps & { second: boolean }) {
  const dueAfter = (on: string) => (second ? moveDay(on, { days: SECOND_DAYS }) : dueFor(r.kind, on));
  const [on, setOn] = useState(today());
  const [picked, setPicked] = useState<string | null>(null);
  const usual = badDate(on, "") || !on ? "" : dueAfter(on);
  const due = picked ?? usual;
  return (
    <Wizard
      title={second ? "Mark the second letter as sent" : "Mark the letter as sent"}
      finish="Save"
      finishing="Saving..."
      busy={busy}
      error={error}
      onFinish={() => act({ action: second ? "second_sent" : "sent", on, due }, onClose)}
      onClose={onClose}
      data-testid="request-sent-form"
      steps={[
        {
          name: "Dates",
          title: "When did it go out?",
          hint: "Your team gets a reminder a week before the reply is due, and another if it's late.",
          check: () => (on ? "" : "Please add the date you sent it.") || badDate(on, "The date you sent it") || badDate(due, "The due date"),
          body: (
            <div className="pair">
              <div className="field">
                <label htmlFor="request-on">Sent on</label>
                <DateField id="request-on" value={on} onChange={setOn} />
              </div>
              <div className="field">
                <label htmlFor="request-due">Reply due</label>
                <DateField key={usual} id="request-due" value={due} onChange={setPicked} />
              </div>
            </div>
          ),
        },
      ]}
    />
  );
}

function DueStep({ r, act, busy, error, onClose }: StepProps) {
  const [due, setDue] = useState(r.due_on ?? "");
  return (
    <Wizard
      title="Change the due date"
      finish="Save"
      finishing="Saving..."
      busy={busy}
      error={error}
      onFinish={() => act({ action: "due", due }, onClose)}
      onClose={onClose}
      steps={[
        {
          name: "Date",
          title: "When should the reply be here?",
          hint: "If the provider asked for more time, use the date they gave you. The reminders move with it.",
          check: () => (due ? "" : "Please add a date.") || badDate(due, "The due date"),
          body: (
            <div className="field">
              <label htmlFor="request-due">Reply due</label>
              <DateField id="request-due" value={due} onChange={setDue} />
            </div>
          ),
        },
      ]}
    />
  );
}

function RefusedStep({ act, busy, error, onClose }: StepProps) {
  const [note, setNote] = useState("");
  return (
    <Wizard
      title="Mark the request as refused"
      finish="Save"
      finishing="Saving..."
      busy={busy}
      error={error}
      onFinish={() => act({ action: "refused", note }, onClose)}
      onClose={onClose}
      steps={[
        {
          name: "Reason",
          title: "What did they say?",
          hint: "The reminders stop, and the records go back on the list so you can ask in another way.",
          check: () => (note.trim() ? "" : "Please add what they said."),
          body: (
            <div className="field">
              <label htmlFor="request-refused">Their reason</label>
              <textarea id="request-refused" rows={3} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} placeholder="They need their own authorization form" aria-required="true" />
            </div>
          ),
        },
      ]}
    />
  );
}

/** What was asked for, with a tick for what came. New files tick these on their own. */
function Arrived({ r, records, canEdit, busy, act }: { r: RecordRequest; records: Records; canEdit: boolean; busy: boolean; act: Act }) {
  const inNow = r.items.flatMap((item, i) => (item.state === "in" ? [i] : []));
  const toggle = (i: number) => act({ action: "arrived", items: inNow.includes(i) ? inNow.filter((n) => n !== i) : [...inNow, i] });
  return (
    <section>
      <h2>What came back</h2>
      <ul className="request-items">
        {r.items.map((item, i) => (
          <li key={item.keys[0]}>
            <label>
              <input type="checkbox" checked={item.state === "in"} disabled={!canEdit || busy || item.state === "dropped"} onChange={() => toggle(i)} data-testid="request-arrived" />
              <span>
                {item.ask}.
                {item.state === "part" && <span className="muted small"> Still to come: {item.left}.</span>}
                {item.state === "dropped" && <span className="muted small"> Marked as not needed.</span>}
                {item.state === "open" && !records.missing.some((m) => m.keys.some((k) => item.keys.includes(k))) && <span className="muted small"> No longer on the missing list, so please check whether you have it.</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {canEdit && isOut(r) && <p className="hint">When the reply arrives, add it to the records Vault and read it. Whitlock ticks what it finds, and you can tick the rest.</p>}
    </section>
  );
}

function RequestPanel({ r, records, canEdit, onClose }: { r: RecordRequest; records: Records; canEdit: boolean; onClose: () => void }) {
  const router = useRouter();
  const day = useToday();
  const [second, setSecond] = useState(isLate(r) && !r.second_sent_on);
  const [editing, setEditing] = useState(false);
  const [step, setStep] = useState<Step | "edit" | "fill" | null>(null);
  const [saving, setSaving] = useState(false);
  // Busy until the page shows what was saved, so a quick second click never works from old details.
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;
  const [error, setError] = useState("");
  const send = async (work: () => Promise<unknown>, after?: () => void) => {
    setSaving(true);
    setError("");
    try {
      await work();
      after?.();
      startRefresh(() => router.refresh());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const act: Act = (body, after) => void send(() => api(`/api/record-requests/${r.id}`, { method: "PATCH", body: { revision: r.revision, ...body } }), after);
  const remove = async () => {
    if (await confirmBox("Delete this draft? What it asks for stays on the missing list, so you can write a new one.", "Delete")) void send(() => api(`/api/record-requests/${r.id}`, { method: "DELETE" }), onClose);
  };
  const open = (next: Step | "edit" | "fill") => () => {
    setError("");
    setStep(next);
  };
  const close = () => setStep(null);
  const stepProps = { r, act, busy, error, onClose: close };
  if (step === "edit") return <EditRequest request={r} busy={busy} error={error} onClose={close} onSave={(body) => act(body, close)} />;
  if (step === "fill") return <FillRequest request={r} busy={busy} error={error} onClose={close} onSave={(body) => act({ action: "fill", ...body }, close)} />;
  if (step === "sent" || step === "second_sent") return <SentStep {...stepProps} second={step === "second_sent"} />;
  if (step === "due") return <DueStep {...stepProps} />;
  if (step === "refused") return <RefusedStep {...stepProps} />;

  const draft = r.status === "draft";
  const hasSecond = isLate(r) || r.second !== null || r.second_sent_on !== null;
  const showSecond = second && hasSecond;
  const canWord = canEdit && (showSecond ? isWaiting(r) && !r.second_sent_on : draft);
  const left = canWord ? blanks(r, showSecond) : 0;
  const gone = draft ? r.items.filter((i) => !waiting(i)).length : 0;
  const empty = gone === r.items.length;
  return (
    <Panel title={r.provider} hint={summary(r)} wide onClose={onClose}>
      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}
      <div className="request-view">
        <aside className="request-side">
          <RequestPill r={r} />
          {r.status === "refused" && <p className="request-refusal">They said: {r.note}</p>}
          {canWord && (
            <section>
              <h2>{showSecond ? "Send the second letter" : "Before you send it"}</h2>
              {left > 0 && <div className="alert warn">{count(left, "detail")} still to add. {left === 1 ? "It's" : "They're"} marked in the letter.</div>}
              {gone > 0 && <p className="hint">{empty ? "Everything in this letter is already in the file or not needed, so you can delete it." : `The letter leaves out ${count(gone, "record")} you no longer need to ask for.`}</p>}
              <p className="hint">Whitlock never sends letters. Please have a lawyer read it, then mail or fax it{r.kind === "firm" ? " with the signed authorization" : " once your client signs it"}.</p>
              <button type="button" className="btn" disabled={busy || empty} onClick={open(showSecond ? "second_sent" : "sent")} data-testid="request-mark-sent">
                <Send size={14} /> Mark as sent
              </button>
            </section>
          )}
          {!draft && <Arrived r={r} records={records} canEdit={canEdit} busy={busy} act={act} />}
          {isWaiting(r) && (
            <section>
              <h2>Reply due</h2>
              <p className="request-due">
                {showDay(r.due_on ?? "")}
                {canEdit && (
                  <button type="button" className="btn ghost sm" disabled={busy} onClick={open("due")} data-testid="request-change-due">
                    <CalendarDays size={14} /> Change
                  </button>
                )}
              </p>
            </section>
          )}
          <div className="request-more">
            <a className="btn secondary" href={datedLink(`/api/record-requests/${r.id}/letter${showSecond ? "?second=1" : ""}`, day)} download data-testid="request-download">
              <Download size={14} /> Download for Word
            </a>
            {canEdit && draft && (
              <button type="button" className="btn ghost" disabled={busy} onClick={open("edit")} data-testid="request-edit">
                <Pencil size={14} /> Edit the details
              </button>
            )}
            {canWord && !draft && !(r.born_on && r.reply_to && r.address) && (
              <button type="button" className="btn ghost" disabled={busy} onClick={open("fill")} data-testid="request-fill">
                <Pencil size={14} /> Add missing details
              </button>
            )}
            {canWord && !editing && (
              <button type="button" className="btn ghost" onClick={() => setEditing(true)} data-testid="request-reword">
                <PenLine size={14} /> Change the wording
              </button>
            )}
            {canEdit && isWaiting(r) && (
              <button type="button" className="btn ghost" disabled={busy} onClick={open("refused")} data-testid="request-refuse">
                <X size={14} /> They said no
              </button>
            )}
            {canEdit && r.status === "refused" && (
              <button type="button" className="btn ghost" disabled={busy} onClick={() => act({ action: "waiting" })}>
                <Undo2 size={14} /> Still waiting for them
              </button>
            )}
            {canEdit && r.status === "sent" && !r.second_sent_on && (
              <button type="button" className="btn ghost" disabled={busy} onClick={() => act({ action: "draft" })} data-testid="request-unsend">
                <Undo2 size={14} /> It wasn&apos;t sent
              </button>
            )}
            {canEdit && draft && (
              <button type="button" className="btn ghost" disabled={busy} onClick={() => void remove()} data-testid="request-delete">
                <Trash2 size={14} /> Delete the draft
              </button>
            )}
          </div>
        </aside>
        <div className="request-main">
          {hasSecond && (
            <div className="tabs">
              {[false, true].map((s) => (
                <button
                  type="button"
                  key={String(s)}
                  className={showSecond === s ? "on" : ""}
                  aria-pressed={showSecond === s}
                  onClick={() => {
                    setSecond(s);
                    setEditing(false);
                  }}
                >
                  {s ? "Second letter" : "First letter"}
                </button>
              ))}
            </div>
          )}
          {canWord && editing ? (
            <LetterEditor r={r} second={showSecond} busy={busy} onClose={() => setEditing(false)} onSave={(text) => act({ action: "letter", second: showSecond, text }, () => setEditing(false))} />
          ) : (
            <LetterSheet r={r} second={showSecond} />
          )}
        </div>
      </div>
    </Panel>
  );
}

/** The letters asking providers for missing records, and where each one stands. */
export function RecordRequests({ records, canEdit, onAsk }: { records: Records; canEdit: boolean; onAsk: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const { requests, missing } = records;
  const open = requests.find((r) => r.id === openId);
  const toAsk = missing.filter((m) => !requestFor(requests, m)).length;
  const ask = canEdit && toAsk > 0 && (
    <button type="button" className="btn secondary" onClick={onAsk} data-testid="request-new">
      Request records
    </button>
  );
  if (!requests.length)
    return (
      <EmptyState figure="sorter" title="No requests yet" action={ask}>
        <p>{toAsk ? "Pick the records you're missing, and Whitlock writes one letter for each provider." : "When these records point to something you don't have, you can ask the provider for it here."}</p>
      </EmptyState>
    );
  return (
    <>
      <div className="row request-top">
        <p className="grow small muted">Whitlock writes these and keeps track of the replies. You send them.</p>
        {ask}
      </div>
      <ul className="request-list" data-testid="request-list">
        {requests.map((r) => (
          <li key={r.id}>
            <button type="button" className="request-row" onClick={() => setOpenId(r.id)} data-testid="request-open">
              <span className="grow">
                <b>{r.provider}</b>
                <span className="muted small">
                  {count(r.items.length, "record")} · {summary(r)}
                </span>
              </span>
              <RequestPill r={r} />
              <ChevronRight size={16} />
            </button>
          </li>
        ))}
      </ul>
      {open && <RequestPanel r={open} records={records} canEdit={canEdit} onClose={() => setOpenId(null)} />}
    </>
  );
}
