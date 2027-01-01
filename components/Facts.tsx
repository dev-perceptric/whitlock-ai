"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bandage, BookOpenText, Building2, CalendarDays, FileText, ListMinus, ListPlus, Merge, Pencil, Plus, Receipt, Search, Stethoscope, Trash2, UserRound } from "lucide-react";
import { api } from "@/lib/client";
import { dollarsAndCents } from "@/lib/money";
import { sameWords, shortText } from "@/lib/short-text";
import { EmptyState } from "./EmptyState";
import { confirmBox } from "./Confirm";
import { useAction } from "./Matters";
import { Select } from "./Select";
import { Panel, Wizard, type WizardStep } from "./Wizard";

export type FactRow = {
  id: string;
  happened_on: string | null;
  date_text: string;
  description: string;
  people: string[];
  issue: string;
  document_id: string | null;
  filename: string | null;
  page: number | null;
  quote: string;
  source: "ai" | "person";
  edited: boolean;
  kind: FactKind;
  provider: string;
  amount: string | null;
  counted: boolean;
  early: boolean;
  duplicate_ok: boolean;
  needs_review: boolean;
  review_note: string;
};
type FactKind = "event" | "visit" | "injury" | "bill";
export type EntityRow = { id: string; kind: "person" | "organization"; name: string; aliases: string[]; role: string; document_id: string | null; filename: string | null; page: number | null; quote: string; mentions: number };

export const KIND_LABEL: Record<FactKind, string> = { event: "Event", visit: "Visit", injury: "Injury", bill: "Bill" };
const KINDS = Object.keys(KIND_LABEL) as FactKind[];
const KIND_ICON = { event: CalendarDays, visit: Stethoscope, injury: Bandage, bill: Receipt };

const QUOTE_IN_LINK = 200;
const LONG_DATE: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" };

export const factDate = (f: Pick<FactRow, "happened_on" | "date_text">) => (f.happened_on ? new Date(`${f.happened_on}T00:00:00Z`).toLocaleDateString("en-US", LONG_DATE) : f.date_text || "Undated");

/** A link that opens the file at the page, with the quote highlighted. */
export function sourceHref(vaultId: string, f: { document_id: string | null; page: number | null; quote: string }): string | null {
  if (!f.document_id) return null;
  const q = f.quote ? `&q=${encodeURIComponent(f.quote.slice(0, QUOTE_IN_LINK))}` : "";
  return f.page ? `/vault/${vaultId}/documents/${f.document_id}?page=${f.page}${q}#page-${f.page}` : `/vault/${vaultId}/documents/${f.document_id}`;
}

export function SourceLink({ vaultId, f }: { vaultId: string; f: { document_id: string | null; filename: string | null; page: number | null; quote: string } }) {
  const href = sourceHref(vaultId, f);
  if (!href)
    return (
      <span className="fact-source none">
        <UserRound size={14} aria-hidden /> Added by the team
      </span>
    );
  return (
    <Link href={href} className="fact-source" data-testid="fact-source" title={[f.filename, f.quote].filter(Boolean).join(": ")}>
      <FileText size={14} aria-hidden />
      <span className="fact-file">{f.filename}</span>
      {f.page && <span className="fact-page">p. {f.page}</span>}
    </Link>
  );
}

/** Read the Vault's new and changed files for facts. */
export function ReadFactsButton({ vaultId, running, label }: { vaultId: string; running: boolean; label: string }) {
  const { busy, error, run } = useAction();
  return (
    <>
      <button type="button" className="btn" onClick={() => run(async () => void (await api(`/api/vaults/${vaultId}/facts/read`, { body: {} })))} disabled={busy || running} data-testid="facts-read">
        <BookOpenText size={15} /> {running ? "Reading files..." : label}
      </button>
      {error && <span className="error-text small">{error}</span>}
    </>
  );
}

type Draft = { id?: string; date: string; description: string; people: string; issue: string; kind: FactKind; provider: string; amount: string };
const EMPTY: Draft = { date: "", description: "", people: "", issue: "", kind: "event", provider: "", amount: "" };
const draftOf = (f: FactRow): Draft => ({ id: f.id, date: f.happened_on ?? f.date_text, description: f.description, people: f.people.join("; "), issue: f.issue, kind: f.kind, provider: f.provider, amount: f.amount ?? "" });

/** Marks a fact a person should look at, and says why. */
export function CheckThis({ f }: { f: Pick<FactRow, "needs_review" | "review_note"> }) {
  if (!f.needs_review) return null;
  return (
    <div className="small fact-check" data-testid="fact-check">
      <span className="pill amber">Check this</span> {f.review_note}
    </div>
  );
}

function FactDialog({ vaultId, draft, medical, onClose }: { vaultId: string; draft: Draft; medical: boolean; onClose: () => void }) {
  const router = useRouter();
  const [d, setD] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setD({ ...d, [k]: e.target.value });
  async function save() {
    setBusy(true);
    setError("");
    const body = { date: d.date, description: d.description, issue: d.issue, people: d.people.split(";").map((p) => p.trim()).filter(Boolean), ...(medical ? { kind: d.kind, provider: d.provider, amount: d.kind === "bill" ? d.amount : "" } : {}) };
    try {
      if (d.id) await api(`/api/facts/${d.id}`, { method: "PATCH", body });
      else await api(`/api/vaults/${vaultId}/facts`, { body });
      onClose();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const treatment: WizardStep = {
    name: "Treatment",
    title: "What kind of record is it?",
    hint: "Bills count toward the total in the demand letter.",
    body: (
      <>
        <div className="pair">
          <div className="field">
            <label htmlFor="fact-kind">Type</label>
            <Select id="fact-kind" value={d.kind} onChange={(kind) => setD({ ...d, kind })} options={KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} />
          </div>
          {d.kind === "bill" && (
            <div className="field">
              <label htmlFor="fact-amount">Amount billed</label>
              <input type="text" id="fact-amount" value={d.amount} onChange={set("amount")} maxLength={30} placeholder="$1,250.00" autoComplete="off" />
            </div>
          )}
        </div>
        <div className="field">
          <label htmlFor="fact-provider">Provider</label>
          <input type="text" id="fact-provider" value={d.provider} onChange={set("provider")} maxLength={120} placeholder="Mercy General Hospital" autoComplete="off" />
        </div>
      </>
    ),
  };
  return (
    <Wizard
      title={d.id ? "Edit fact" : "Add a fact"}
      editing={Boolean(d.id)}
      finish="Save fact"
      finishing="Saving..."
      busy={busy}
      error={error}
      onFinish={() => void save()}
      onClose={onClose}
      figure="timeline"
      data-testid="fact-form"
      steps={[
        {
          name: "Event",
          title: "What happened, and when?",
          check: () => (d.description.trim() ? "" : "Please say what happened."),
          body: (
            <>
              <div className="field">
                <label htmlFor="fact-desc">What happened</label>
                <textarea id="fact-desc" value={d.description} onChange={set("description")} rows={3} maxLength={400} aria-required="true" />
              </div>
              <div className="field">
                <label htmlFor="fact-date">Date</label>
                <input type="text" id="fact-date" value={d.date} onChange={set("date")} placeholder="2024-03-04 or March 4, 2024" maxLength={60} autoComplete="off" />
              </div>
            </>
          ),
        },
        ...(medical ? [treatment] : []),
        {
          name: "People",
          title: "Who was involved?",
          hint: "Names and an issue let you filter the timeline later.",
          body: (
            <>
              <div className="field">
                <label htmlFor="fact-people">
                  People and organizations <span className="muted">(separate with ;)</span>
                </label>
                <input type="text" id="fact-people" value={d.people} onChange={set("people")} placeholder="John Smith; Acme Robotics, Inc." autoComplete="off" />
              </div>
              <div className="field">
                <label htmlFor="fact-issue">Issue</label>
                <input type="text" id="fact-issue" value={d.issue} onChange={set("issue")} maxLength={60} placeholder="Defect" autoComplete="off" />
              </div>
            </>
          ),
        },
      ]}
    />
  );
}

/** Type in a fact the files do not have. */
export function AddFact({ vaultId, medical }: { vaultId: string; medical: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn secondary" onClick={() => setOpen(true)} data-testid="fact-add">
        <Plus size={15} /> Add a fact
      </button>
      {open && <FactDialog vaultId={vaultId} draft={EMPTY} medical={medical} onClose={() => setOpen(false)} />}
    </>
  );
}

/** What kind of record a fact is, as an icon. */
export function KindIcon({ kind }: { kind: FactKind }) {
  const Icon = KIND_ICON[kind];
  return (
    <span className="fact-kind" title={KIND_LABEL[kind]}>
      <Icon size={16} aria-hidden />
      <span className="sr-only">{KIND_LABEL[kind]}</span>
    </span>
  );
}

/** The events, one row each, with the quote and a link to its page. */
export function FactsTable({ vaultId, facts, canEdit, medical = false }: { vaultId: string; facts: FactRow[]; canEdit: boolean; medical?: boolean }) {
  const [editing, setEditing] = useState<Draft | null>(null);
  const { error, run } = useAction();
  const remove = async (f: FactRow) => {
    if (!(await confirmBox("Delete this fact?", "Delete"))) return;
    void run(async () => void (await api(`/api/facts/${f.id}`, { method: "DELETE" })));
  };
  const count = (f: FactRow) => api(`/api/facts/${f.id}`, { method: "PATCH", body: { counted: !f.counted } });
  return (
    <div data-testid="facts-table">
      {error && <div className="alert error">{error}</div>}
      {facts.length === 0 ? (
        <EmptyState figure="timeline" title="No events yet">
          Read the files to pull out people, organizations and dated events.
        </EmptyState>
      ) : (
        <table className="dtable facts">
          <thead>
            <tr>
              <th>Date</th>
              <th>Event</th>
              <th>{medical ? "Provider" : "People"}</th>
              {medical ? <th className="num">Billed</th> : <th>Issue</th>}
              <th>Source</th>
              {canEdit && <th />}
            </tr>
          </thead>
          <tbody>
            {facts.map((f, i) => {
              const sameDay = i > 0 && factDate(facts[i - 1]) === factDate(f);
              return (
                <tr key={f.id} data-testid="fact-row" className={sameDay ? "same-day" : ""}>
                  <td className="nowrap">{sameDay ? <span className="sr-only">{factDate(f)}</span> : factDate(f)}</td>
                  <td>
                    <div className="fact-what">
                      {medical && <KindIcon kind={f.kind} />}
                      <div>
                        {shortText(f)}
                        {f.quote && !sameWords(f.quote, f.description) && <div className="fact-quote">&ldquo;{f.quote}&rdquo;</div>}
                        <CheckThis f={f} />
                      </div>
                    </div>
                  </td>
                  <td className="small">{medical ? f.provider || f.people.join(", ") : f.people.join(", ")}</td>
                  {medical ? (
                    <td className="num">
                      {f.amount && dollarsAndCents(Number(f.amount))}
                      {!f.counted && f.kind === "bill" && <div className="muted small">{f.early ? "Left out: before the date of loss" : "Left out"}</div>}
                    </td>
                  ) : (
                    <td>{f.issue && <span className="pill">{f.issue}</span>}</td>
                  )}
                  <td className="small">
                    <SourceLink vaultId={vaultId} f={f} />
                    {f.source !== "person" && f.edited && <div className="muted small">Edited</div>}
                  </td>
                  {canEdit && (
                    <td className="row-icons">
                      {f.kind === "bill" && (
                        <button type="button" className="icon-btn" aria-label={f.counted ? "Leave out of the total" : "Count in the total"} title={f.counted ? "Leave out of the total" : "Count in the total"} onClick={() => void run(async () => void (await count(f)))} data-testid="fact-count">
                          {f.counted ? <ListMinus size={15} /> : <ListPlus size={15} />}
                        </button>
                      )}
                      <button type="button" className="icon-btn" aria-label="Edit fact" title="Edit" onClick={() => setEditing(draftOf(f))}>
                        <Pencil size={15} />
                      </button>
                      <button type="button" className="icon-btn" aria-label="Delete fact" title="Delete" onClick={() => remove(f)}>
                        <Trash2 size={15} />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {editing && <FactDialog vaultId={vaultId} draft={editing} medical={medical} onClose={() => setEditing(null)} />}
    </div>
  );
}

function EntityDialog({ e, others, onClose }: { e: EntityRow; others: EntityRow[]; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(e.name);
  const [role, setRole] = useState(e.role);
  const [kind, setKind] = useState(e.kind);
  const [into, setInto] = useState("");
  const [error, setError] = useState("");
  const act = async (fn: () => Promise<unknown>) => {
    setError("");
    try {
      await fn();
      onClose();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <Panel title={`Edit ${e.name}`} onClose={onClose}>
      {error && <div className="alert error">{error}</div>}
      <form onSubmit={(ev) => (ev.preventDefault(), void act(() => api(`/api/fact-entities/${e.id}`, { method: "PATCH", body: { name, role, kind } })))}>
        <div className="field">
          <label htmlFor="ent-name">Name</label>
          <input type="text" id="ent-name" value={name} onChange={(ev) => setName(ev.target.value)} maxLength={120} required />
        </div>
        <div className="field">
          <label htmlFor="ent-role">Role</label>
          <input type="text" id="ent-role" value={role} onChange={(ev) => setRole(ev.target.value)} maxLength={80} placeholder="CFO of Acme" />
        </div>
        <div className="field">
          <label htmlFor="ent-kind">Kind</label>
          <Select
            id="ent-kind"
            value={kind}
            onChange={(v) => setKind(v === "organization" ? "organization" : "person")}
            options={[{ value: "person", label: "Person" }, { value: "organization", label: "Organization" }]}
          />
        </div>
        <div className="row">
          <span className="spacer" />
          <button type="submit" className="btn">
            Save
          </button>
        </div>
      </form>
      <div className="field facts-gap">
        <label htmlFor="ent-merge">Same as another name? Merge into</label>
        <div className="row">
          <Select
            id="ent-merge"
            value={into}
            onChange={setInto}
            data-testid="entity-merge-into"
            placeholder="Pick a name"
            options={others.filter((o) => o.id !== e.id && o.kind === e.kind).map((o) => ({ value: o.id, label: o.name }))}
          />
          <button type="button" className="btn secondary" disabled={!into} onClick={() => void act(() => api(`/api/fact-entities/${e.id}/merge`, { body: { into } }))} data-testid="entity-merge">
            <Merge size={15} /> Merge
          </button>
        </div>
      </div>
    </Panel>
  );
}

/** People and organizations, with the other names each goes by. */
export function EntityList({ vaultId, entities, canEdit }: { vaultId: string; entities: EntityRow[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<EntityRow | null>(null);
  if (!entities.length)
    return (
      <EmptyState figure="people" title="No people or organizations yet">
        Read the files to find them.
      </EmptyState>
    );
  return (
    <>
      <table className="dtable facts" data-testid="entities">
        <thead>
          <tr>
            <th>Name</th>
            <th>Also called</th>
            <th>Role</th>
            <th className="num">Events</th>
            <th>First seen</th>
            {canEdit && <th />}
          </tr>
        </thead>
        <tbody>
          {entities.map((e) => (
            <tr key={e.id} data-testid="entity-row">
              <td>
                <Link href={`/vault/${vaultId}/facts?view=timeline&person=${e.id}`} className="name" title={e.kind === "person" ? "Person" : "Organization"}>
                  {e.kind === "person" ? <UserRound size={16} aria-hidden /> : <Building2 size={16} aria-hidden />}
                  <span className="sr-only">{e.kind === "person" ? "Person:" : "Organization:"}</span>
                  <span>{e.name}</span>
                </Link>
              </td>
              <td className="small" data-testid="entity-aliases">
                {e.aliases.join(", ")}
              </td>
              <td className="small">{e.role}</td>
              <td className="num">{e.mentions}</td>
              <td className="small">
                <SourceLink vaultId={vaultId} f={e} />
              </td>
              {canEdit && (
                <td>
                  <button type="button" className="icon-btn" aria-label={`Edit ${e.name}`} title="Edit" onClick={() => setEditing(e)}>
                    <Pencil size={15} />
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {editing && <EntityDialog e={editing} others={entities} onClose={() => setEditing(null)} />}
    </>
  );
}

type Answer = { answer: string; confidence: "high" | "medium" | "low"; reason: string; earliest: FactRow | null; cited: FactRow[] };
const CONFIDENCE_LABEL = { high: "Sure", medium: "Fairly sure", low: "Not sure" };
const CONFIDENCE_TONE = { high: "green", medium: "amber", low: "" };

/** Ask who knew what, and when. */
export function AskFacts({ vaultId }: { vaultId: string }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const { busy, error, run } = useAction();
  const ask = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => setAnswer(await api<Answer>(`/api/vaults/${vaultId}/facts/ask`, { body: { question } })), false);
  };
  return (
    <div data-testid="facts-ask">
      <form onSubmit={ask} className="row">
        <input type="text" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="When did the CFO first learn of the defect?" aria-label="Question" style={{ flex: 1 }} maxLength={1000} required />
        <button type="submit" className="btn" disabled={busy}>
          <Search size={15} /> {busy ? "Asking..." : "Ask"}
        </button>
      </form>
      {error && <div className="alert error">{error}</div>}
      {answer && (
        <div className="card facts-gap" data-testid="facts-answer">
          <p>{answer.answer}</p>
          <p className="small">
            <span className={`pill ${CONFIDENCE_TONE[answer.confidence]}`} data-testid="facts-confidence">
              {CONFIDENCE_LABEL[answer.confidence]}
            </span>{" "}
            <span className="muted">{answer.reason}</span>
          </p>
          {answer.cited.length > 0 && (
            <ol className="fact-cites">
              {answer.cited.map((f) => (
                <li key={f.id} data-testid="facts-cited">
                  <b>{factDate(f)}</b> {f.description} · <SourceLink vaultId={vaultId} f={f} />
                  {answer.earliest?.id === f.id && <span className="pill green small">Earliest</span>}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
