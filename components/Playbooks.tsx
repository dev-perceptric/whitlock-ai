"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowDown, ArrowLeftRight, ArrowUp, Ban, BookCheck, Check, ChevronRight, CircleCheck, FileUp, ListChecks, Plus, Quote, Save, Sparkles, Table2, Trash2, Users, X } from "lucide-react";
import { api } from "@/lib/client";
import { EditDiff, NotPlaced, outEdit, RedlineOut, TakeOrLeave, type PlacedEdit } from "./RedlineOut";
import { Select } from "./Select";
import { Panel, Wizard } from "./Wizard";
import { Choices } from "./Choices";
import { confirmBox } from "./Confirm";

export type RuleDraft = { clause: string; preferred: string; fallback: string; never: string; sample: string };
type Source = { documentId: string; filename: string; quote: string };
type DraftedRule = RuleDraft & { sources: Source[] };
type FileOption = { id: string; filename: string; vault_id: string; vault_name: string };
type Person = { id: string; name: string };

const EMPTY_RULE: RuleDraft = { clause: "", preferred: "", fallback: "", never: "", sample: "" };
const MAX_EXAMPLES = 10;
const QUOTE_PREVIEW = 240;
const STATUS_PILL: Record<string, string> = { meets: "green", fallback: "amber", fails: "red", missing: "", unchecked: "purple" };
const STATUS_LABEL: Record<string, string> = { meets: "Meets", fallback: "Fallback", fails: "Fails", missing: "Missing", unchecked: "Needs review" };

function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const copy = list.slice();
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

// ---------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------

export function PlaybookEditor({
  id,
  initial,
  files,
  people,
  canDelete,
}: {
  id: string | null;
  initial: { name: string; contractType: string; description: string; rules: RuleDraft[]; editors: string[] };
  files: FileOption[];
  people: Person[];
  canDelete: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [contractType, setContractType] = useState(initial.contractType);
  const [description, setDescription] = useState(initial.description);
  const [rules, setRules] = useState<RuleDraft[]>(initial.rules.length ? initial.rules : [{ ...EMPTY_RULE }]);
  const [editors, setEditors] = useState<string[]>(initial.editors);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [adding, setAdding] = useState<"examples" | "file" | null>(null);
  // One rule is open at a time, so a long playbook stays readable. A playbook with one rule starts with it open.
  const [open, setOpen] = useState<number | null>(initial.rules.length > 1 ? null : 0);

  const setRule = (i: number, patch: Partial<RuleDraft>) => setRules((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  function addRules(list: RuleDraft[]) {
    setRules((current) => [...current.filter((r) => r.clause.trim()), ...list]);
    setAdding(null);
    setOpen(null);
  }

  function shift(from: number, to: number) {
    setRules((list) => move(list, from, to));
    setOpen((o) => (o === from ? to : o === to ? from : o));
  }

  function removeRule(i: number) {
    setRules((list) => list.filter((_, j) => j !== i));
    setOpen(null);
  }

  function addRule() {
    setRules((list) => [...list, { ...EMPTY_RULE }]);
    setOpen(rules.length);
  }

  async function save() {
    setBusy(true);
    setError("");
    setSaved(false);
    const body = { name, contractType, description, rules, editors };
    try {
      if (id) {
        await api(`/api/playbooks/${id}`, { method: "PUT", body });
        setSaved(true);
        router.refresh();
      } else {
        const r = await api<{ id: string }>("/api/playbooks", { body });
        router.push(`/library/playbooks/${r.id}`);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!id || !(await confirmBox(`Delete the playbook "${name}"? Past checks stay with their documents.`, "Delete"))) return;
    try {
      await api(`/api/playbooks/${id}`, { method: "DELETE" });
      router.push("/library?tab=playbooks");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="card playbook-editor" data-testid="playbook-editor">
      {error && <div className="alert error">{error}</div>}
      <div className="grid2">
        <div className="field">
          <label htmlFor="pb-name">Name</label>
          <input id="pb-name" type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="Mutual NDA playbook" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="pb-type">Contract type</label>
          <input id="pb-type" type="text" value={contractType} onChange={(e) => setContractType(e.target.value)} maxLength={80} placeholder="NDA" autoComplete="off" />
        </div>
      </div>
      <div className="field">
        <label htmlFor="pb-desc">Description</label>
        <textarea id="pb-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={2} placeholder="When to use this playbook." />
      </div>

      <div className="row pb-gap">
        <h2 className="flush">
          <ListChecks size={17} /> Rules <span className="count">{rules.length}</span>
        </h2>
        <span className="spacer" />
        <button className="btn secondary sm" type="button" onClick={() => setAdding("file")} data-testid="pb-import-open">
          <FileUp size={14} /> Import our playbook
        </button>
        <button className="btn secondary sm" type="button" onClick={() => setAdding("examples")} data-testid="pb-draft-open">
          <Sparkles size={14} /> Draft from signed contracts
        </button>
      </div>

      {rules.map((r, i) => (
        <div className={`rule-card ${open === i ? "open" : ""}`} key={i} data-testid="pb-rule">
          <div className="rule-head">
            <button type="button" className="rule-open" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} data-testid="pb-rule-open">
              <ChevronRight size={15} aria-hidden />
              <b>{r.clause.trim() || `Rule ${i + 1}`}</b>
              {open !== i && <span className="ellipsis muted small">{r.preferred || r.fallback || r.never}</span>}
            </button>
            <button className="icon-btn" type="button" onClick={() => shift(i, i - 1)} aria-label={`Move rule ${i + 1} up`} title="Move up" disabled={i === 0}>
              <ArrowUp size={14} />
            </button>
            <button className="icon-btn" type="button" onClick={() => shift(i, i + 1)} aria-label={`Move rule ${i + 1} down`} title="Move down" disabled={i === rules.length - 1}>
              <ArrowDown size={14} />
            </button>
            <button className="icon-btn" type="button" onClick={() => removeRule(i)} aria-label={`Remove rule ${i + 1}`} title="Remove" disabled={rules.length === 1}>
              <Trash2 size={14} />
            </button>
          </div>
          {open === i && (
            <div className="rule-body">
              <div className="field">
                <label htmlFor={`pb-clause-${i}`}>Clause</label>
                <input id={`pb-clause-${i}`} type="text" value={r.clause} onChange={(e) => setRule(i, { clause: e.target.value })} maxLength={120} placeholder="Term of confidentiality" />
              </div>
              <div className="grid3">
                <div className="field">
                  <label htmlFor={`pb-preferred-${i}`} className="pos good">
                    <CircleCheck size={14} /> Preferred
                  </label>
                  <textarea id={`pb-preferred-${i}`} value={r.preferred} onChange={(e) => setRule(i, { preferred: e.target.value })} rows={3} maxLength={2000} placeholder="2 years after disclosure." />
                </div>
                <div className="field">
                  <label htmlFor={`pb-fallback-${i}`} className="pos fair">
                    <ArrowLeftRight size={14} /> Fallback
                  </label>
                  <textarea id={`pb-fallback-${i}`} value={r.fallback} onChange={(e) => setRule(i, { fallback: e.target.value })} rows={3} maxLength={2000} placeholder="Up to 3 years." />
                </div>
                <div className="field">
                  <label htmlFor={`pb-never-${i}`} className="pos bad">
                    <Ban size={14} /> Never OK
                  </label>
                  <textarea id={`pb-never-${i}`} value={r.never} onChange={(e) => setRule(i, { never: e.target.value })} rows={3} maxLength={2000} placeholder="Perpetual obligations." />
                </div>
              </div>
              <div className="field">
                <label htmlFor={`pb-sample-${i}`} className="pos">
                  <Quote size={14} /> Sample wording
                </label>
                <textarea id={`pb-sample-${i}`} value={r.sample} onChange={(e) => setRule(i, { sample: e.target.value })} rows={2} maxLength={4000} placeholder="The obligations in this Section last for two (2) years after each disclosure." />
              </div>
            </div>
          )}
        </div>
      ))}
      <button className="btn ghost sm" type="button" onClick={addRule} data-testid="pb-add-rule">
        <Plus size={14} /> Add rule
      </button>

      {people.length > 0 && (
        <div className="field pb-gap">
          <label className="pos">
            <Users size={14} /> Who else can change it
          </label>
          <p className="muted small flush">Everyone can use it. Owners, admins and the author can always change it.</p>
          <div className="chip-row">
            {people.map((p) => (
              <label key={p.id} className={`chip ${editors.includes(p.id) ? "on" : ""}`}>
                <input
                  type="checkbox"
                  checked={editors.includes(p.id)}
                  onChange={(e) => setEditors((list) => (e.target.checked ? [...list, p.id] : list.filter((x) => x !== p.id)))}
                />
                {p.name}
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="row pb-gap">
        {canDelete && id && (
          <button className="btn ghost" type="button" onClick={remove}>
            <Trash2 size={14} /> Delete
          </button>
        )}
        <span className="spacer" />
        {saved && <span className="muted small">Saved</span>}
        <button className="btn" type="button" onClick={save} disabled={busy || !name.trim()} data-testid="pb-save">
          <Save size={15} /> {busy ? "Saving..." : "Save playbook"}
        </button>
      </div>

      {adding === "examples" && <DraftFromExamples files={files} contractType={contractType} onClose={() => setAdding(null)} onUse={addRules} />}
      {adding === "file" && <ImportPlaybook onClose={() => setAdding(null)} onUse={addRules} />}
    </div>
  );
}

/** What a rule prefers, accepts and refuses, each with its own mark. */
export function RulePositions({ rule }: { rule: Pick<RuleDraft, "preferred" | "fallback" | "never"> }) {
  const rows = [
    { label: "Preferred", text: rule.preferred, icon: CircleCheck, tone: "good" },
    { label: "Fallback", text: rule.fallback, icon: ArrowLeftRight, tone: "fair" },
    { label: "Never OK", text: rule.never, icon: Ban, tone: "bad" },
  ].filter((x) => x.text);
  return (
    <>
      {rows.map((x) => (
        <div key={x.label} className={`small pos ${x.tone}`} title={x.label}>
          <x.icon size={14} aria-hidden />
          <span>
            <span className="sr-only">{x.label}: </span>
            {x.text}
          </span>
        </div>
      ))}
    </>
  );
}

/** Rules the AI wrote, each with the wording behind it. A person keeps or drops each one. */
function CheckRules({ rules, empty, onBack, onUse }: { rules: (RuleDraft & { notes: string[] })[]; empty: string; onBack: () => void; onUse: (rules: RuleDraft[]) => void }) {
  const [keep, setKeep] = useState(() => rules.map(() => true));
  const choose = (i: number, value: boolean) => setKeep((k) => k.map((x, j) => (j === i ? value : x)));
  const kept = rules.filter((_, i) => keep[i]);
  return (
    <>
      {!rules.length && <div className="alert info">{empty}</div>}
      <div className="edit-list">
        {rules.map((r, i) => (
          <div key={i} className={`edit-item ${keep[i] ? "on" : ""}`} data-testid="pb-drafted">
            <div className="edit-head">
              <strong>{r.clause}</strong>
              <span className="spacer" />
              <div className="seg">
                <button className={keep[i] ? "on" : ""} onClick={() => choose(i, true)}>
                  <Check size={13} /> Keep
                </button>
                <button className={keep[i] ? "" : "on"} onClick={() => choose(i, false)}>
                  <X size={13} /> Drop
                </button>
              </div>
            </div>
            <RulePositions rule={r} />
            {r.notes.map((n) => (
              <div key={n} className="pb-quote">
                {n}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="form-actions">
        <button className="btn secondary" onClick={onBack}>
          Back
        </button>
        <span className="spacer" />
        <button className="btn" disabled={!kept.length} data-testid="pb-draft-use" onClick={() => onUse(kept.map(({ clause, preferred, fallback, never, sample }) => ({ clause, preferred, fallback, never, sample })))}>
          Add {kept.length} {kept.length === 1 ? "rule" : "rules"}
        </button>
      </div>
    </>
  );
}

type Imported = { rules: (RuleDraft & { source: string })[]; notes: string[] };

/** Turn the firm's own playbook file into rules. */
function ImportPlaybook({ onClose, onUse }: { onClose: () => void; onUse: (rules: RuleDraft[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Imported | null>(null);

  async function read(file: File | undefined) {
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    setBusy(true);
    setError("");
    try {
      setResult(await api<Imported>("/api/playbooks/import", { form }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <Panel
      title="Import our playbook"
      hint="Already have a negotiation guide in Word or PDF? Whitlock turns it into rules, and each rule shows the words it came from. You check them before anything is added."
      onClose={onClose}
      wide
    >
      {error && <div className="alert error">{error}</div>}
      <input ref={input} type="file" accept=".docx,.pdf,.txt,.md" hidden onChange={(e) => void read(e.target.files?.[0])} data-testid="pb-import-file" />
      {!result && (
        <button className="btn" onClick={() => input.current?.click()} disabled={busy}>
          <FileUp size={15} /> {busy ? "Reading your playbook..." : "Choose a file"}
        </button>
      )}
      {result && (
        <>
          {result.notes.map((n) => (
            <div key={n} className="alert warn">
              {n}
            </div>
          ))}
          <CheckRules rules={result.rules.map((r) => ({ ...r, notes: [`From your file: “${r.source.slice(0, QUOTE_PREVIEW)}”`] }))} empty="No rules were found in this file." onBack={() => setResult(null)} onUse={onUse} />
        </>
      )}
    </Panel>
  );
}

function DraftFromExamples({
  files,
  contractType,
  onClose,
  onUse,
}: {
  files: FileOption[];
  contractType: string;
  onClose: () => void;
  onUse: (rules: RuleDraft[]) => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [drafted, setDrafted] = useState<DraftedRule[] | null>(null);
  const shown = files.filter((f) => !filter || `${f.filename} ${f.vault_name}`.toLowerCase().includes(filter.toLowerCase()));

  async function draft() {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ rules: DraftedRule[] }>("/api/playbooks/draft", { body: { documentIds: picked, contractType } });
      setDrafted(r.rules);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Draft from signed contracts" onClose={onClose} wide>
      {error && <div className="alert error">{error}</div>}
      {!drafted && (
        <>
          <p className="muted small">Pick 3 to 10 contracts of one type that your firm signed. Whitlock drafts the rules from what you usually agreed to. You check each rule before it is added.</p>
          <input type="search" placeholder="Filter files" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter files" />
          <div className="pick-list">
            {shown.map((f) => (
              <label key={f.id} className="pick-row">
                <input
                  type="checkbox"
                  checked={picked.includes(f.id)}
                  disabled={!picked.includes(f.id) && picked.length >= MAX_EXAMPLES}
                  onChange={(e) => setPicked((list) => (e.target.checked ? [...list, f.id] : list.filter((x) => x !== f.id)))}
                />
                <span className="grow ellipsis">{f.filename}</span>
                <span className="muted small">{f.vault_name}</span>
              </label>
            ))}
            {!shown.length && <div className="muted small">No ready files.</div>}
          </div>
          <div className="form-actions">
            <span className="muted small">{picked.length} picked</span>
            <span className="spacer" />
            <button className="btn secondary" onClick={onClose}>
              Cancel
            </button>
            <button className="btn" onClick={draft} disabled={!picked.length || busy} data-testid="pb-draft-run">
              {busy ? "Reading the contracts..." : "Draft rules"}
            </button>
          </div>
        </>
      )}
      {drafted && (
        <CheckRules
          rules={drafted.map((r) => ({ ...r, notes: r.sources.map((q) => `“${q.quote.slice(0, QUOTE_PREVIEW)}” — ${q.filename}`) }))}
          empty="No rules could be drafted from these files."
          onBack={() => setDrafted(null)}
          onUse={onUse}
        />
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Run a playbook over a whole Vault as a review table
// ---------------------------------------------------------------------------

export function CheckVault({ playbookId, vaults }: { playbookId: string; vaults: { id: string; name: string }[] }) {
  const router = useRouter();
  const [vaultId, setVaultId] = useState(vaults[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function make() {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ id: string; vaultId: string }>(`/api/playbooks/${playbookId}/table`, { body: { vaultId } });
      router.push(`/vault/${r.vaultId}/review/${r.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (!vaults.length) return <p className="muted small">Make a Vault first to check many contracts at once.</p>;
  return (
    <div className="inline-form check-vault">
      {error && <div className="alert error">{error}</div>}
      <Select value={vaultId} onChange={setVaultId} aria-label="Vault to check" options={vaults.map((v) => ({ value: v.id, label: v.name }))} />
      <button className="btn secondary" onClick={make} disabled={busy || !vaultId} data-testid="pb-table">
        <Table2 size={15} /> {busy ? "Making table..." : "Check every file in a review table"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Check one document against a playbook
// ---------------------------------------------------------------------------

export type RuleResult = {
  ruleId: string;
  clause: string;
  status: string;
  quote: string;
  reason: string;
  edit: PlacedEdit | null;
  usuallySkipped?: boolean;
};

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={`pill ${STATUS_PILL[status] ?? ""}`} data-testid="pb-status" data-status={status}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function PlaybookCheck({
  documentId,
  vaultId,
  filename,
  canEdit,
  playbooks,
}: {
  documentId: string;
  vaultId: string;
  filename: string;
  canEdit: boolean;
  playbooks: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [playbookId, setPlaybookId] = useState(playbooks[0]?.id ?? "");
  const [results, setResults] = useState<RuleResult[] | null>(null);
  const [unread, setUnread] = useState("");
  const [accepted, setAccepted] = useState<boolean[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [checked, setChecked] = useState("");
  const [strict, setStrict] = useState<"flexible" | "strict">("flexible");
  const [notes, setNotes] = useState("");

  async function run() {
    setBusy("run");
    setError("");
    try {
      const r = await api<{ results: RuleResult[]; unread: string }>(`/api/playbooks/${playbookId}/review`, { body: { documentId, strict: strict === "strict", notes } });
      setResults(r.results);
      setUnread(r.unread);
      setChecked(playbookId);
      setAccepted(r.results.map((x) => !!x.edit?.found && !x.usuallySkipped));
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  const chosen = (results ?? [])
    .map((r, i) => ({ r, i }))
    .filter(({ r, i }) => accepted[i] && r.edit?.found)
    .flatMap(({ r }) => (r.edit ? [outEdit(r.edit)] : []));

  /** Tell Whitlock which suggested edits were applied and which were skipped. Counting is best effort. */
  async function sendChoices() {
    const choices = (results ?? []).map((r, i) => ({ ruleId: r.ruleId, accepted: accepted[i], fixable: !!r.edit?.found })).filter((c) => c.fixable && c.ruleId);
    if (!choices.length || !checked) return;
    try {
      await api(`/api/playbooks/${checked}/choices`, { body: { documentId, choices: choices.map(({ ruleId, accepted: a }) => ({ ruleId, accepted: a })) } });
    } catch {
      // The redline matters more than the count.
    }
  }

  function close() {
    setOpen(false);
    setResults(null);
    setError("");
  }

  if (!open) {
    return (
      <button className="btn secondary" onClick={() => setOpen(true)} data-testid="pb-check-open">
        <BookCheck size={15} /> Check against playbook
      </button>
    );
  }

  const counts = (results ?? []).reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {});

  if (playbooks.length > 0 && !results) {
    return (
      <Wizard
        title="Check against playbook"
        finish="Check the contract"
        finishing="Checking each rule..."
        busy={busy === "run"}
        error={error}
        onFinish={() => void run()}
        onClose={close}
        data-testid="pb-check"
        steps={[
          {
            name: "Playbook",
            title: "Which playbook should Whitlock use?",
            hint: "Whitlock checks this contract against each rule and suggests a fix where one is needed.",
            check: () => (playbookId ? "" : "Please pick a playbook."),
            body: (
              <div className="field">
                <label htmlFor="pb-pick">Playbook</label>
                <Select id="pb-pick" value={playbookId} onChange={setPlaybookId} options={playbooks.map((p) => ({ value: p.id, label: p.name }))} />
              </div>
            ),
          },
          {
            name: "This deal",
            title: "Anything special about this deal?",
            hint: "You can leave this as it is. It helps when the deal is unusual, or when you have less room to negotiate.",
            body: (
              <>
                <Choices
                  label="How firm to be"
                  value={strict}
                  onChange={setStrict}
                  options={[
                    { value: "flexible", label: "Accept fallbacks", hint: "Leave a clause alone when it matches your fallback position." },
                    { value: "strict", label: "Ask for your preferred position", hint: "Suggest a change even when a clause matches your fallback." },
                  ]}
                />
                <div className="field pb-notes">
                  <label htmlFor="pb-notes">
                    Notes for this check <span className="muted">(optional)</span>
                  </label>
                  <textarea id="pb-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={2000} placeholder="We act for the supplier. The client will accept a two-year term." />
                </div>
              </>
            ),
          },
        ]}
      />
    );
  }

  return (
    <Panel title="Check against playbook" onClose={close} wide>
      {error && <div className="alert error">{error}</div>}
      {!playbooks.length && (
        <div className="alert info">
          Your firm has no playbooks yet. <Link href="/library/playbooks/new">Make one</Link>.
        </div>
      )}
      {results && (
        <>
          {unread && <div className="alert warn">{unread}</div>}
          <div className="row small" data-testid="pb-summary">
            {Object.keys(STATUS_LABEL)
              .filter((s) => counts[s])
              .map((s) => (
                <span key={s}>
                  <StatusPill status={s} /> {counts[s]}
                </span>
              ))}
          </div>
          <div className="edit-list">
            {results.map((r, i) => (
              <div key={r.ruleId || i} className={`edit-item ${accepted[i] ? "on" : ""}`} data-testid="pb-result">
                <div className="edit-head">
                  <StatusPill status={r.status} />
                  <strong>{r.clause}</strong>
                  {r.usuallySkipped && (
                    <span className="pill" data-testid="pb-usually-skipped" title="Your firm usually leaves this one as it is">
                      Usually skipped
                    </span>
                  )}
                  <span className="spacer" />
                  {r.edit?.found && (
                    <TakeOrLeave on={accepted[i]} set={(v) => setAccepted((a) => a.map((x, j) => (j === i ? v : x)))} words={["Fix", "Leave"]} />
                  )}
                  {r.edit && !r.edit.found && <NotPlaced why={r.edit.why} />}
                </div>
                {r.quote && <div className="pb-quote">“{r.quote}”</div>}
                <div className="small">{r.reason}</div>
                {r.edit && <EditDiff find={r.edit.find} replace={r.edit.replace} />}
              </div>
            ))}
          </div>
          <RedlineOut documentId={documentId} vaultId={vaultId} filename={filename} canEdit={canEdit} chosen={chosen} count={`${chosen.length} ${chosen.length === 1 ? "fix" : "fixes"} picked`} saveLabel="Save fixes to Vault" onOut={sendChoices} onBack={() => setResults(null)} />
        </>
      )}
    </Panel>
  );
}
