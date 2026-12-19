"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowDown, ArrowUp, BookCheck, Check, Download, Archive, Plus, Sparkles, Trash2, X } from "lucide-react";
import { diffWords } from "diff";
import { api, downloadPost } from "@/lib/client";

export type RuleDraft = { clause: string; preferred: string; fallback: string; never: string; sample: string };
type Source = { documentId: string; filename: string; quote: string };
type DraftedRule = RuleDraft & { sources: Source[] };
type FileOption = { id: string; filename: string; vault_id: string; vault_name: string };
type Person = { id: string; name: string };

const EMPTY_RULE: RuleDraft = { clause: "", preferred: "", fallback: "", never: "", sample: "" };
const MAX_EXAMPLES = 10;
const QUOTE_PREVIEW = 240;
const STATUS_PILL: Record<string, string> = { meets: "green", fallback: "amber", fails: "red", missing: "" };
const STATUS_LABEL: Record<string, string> = { meets: "Meets", fallback: "Fallback", fails: "Fails", missing: "Missing" };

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
  const [drafting, setDrafting] = useState(false);

  const setRule = (i: number, patch: Partial<RuleDraft>) => setRules((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));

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
    if (!id || !confirm(`Delete the playbook "${name}"? Past checks stay with their documents.`)) return;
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
        <h2 className="flush">Rules</h2>
        <span className="muted small">{rules.length}</span>
        <span className="spacer" />
        <button className="btn secondary sm" type="button" onClick={() => setDrafting(true)} data-testid="pb-draft-open">
          <Sparkles size={14} /> Draft from signed contracts
        </button>
      </div>

      {rules.map((r, i) => (
        <div className="rule-card" key={i} data-testid="pb-rule">
          <div className="row">
            <span className="muted small">Rule {i + 1}</span>
            <span className="spacer" />
            <button className="icon-btn" type="button" onClick={() => setRules((l) => move(l, i, i - 1))} aria-label="Move up" disabled={i === 0}>
              <ArrowUp size={14} />
            </button>
            <button className="icon-btn" type="button" onClick={() => setRules((l) => move(l, i, i + 1))} aria-label="Move down" disabled={i === rules.length - 1}>
              <ArrowDown size={14} />
            </button>
            <button className="icon-btn" type="button" onClick={() => setRules((l) => l.filter((_, j) => j !== i))} aria-label="Remove rule" disabled={rules.length === 1}>
              <Trash2 size={14} />
            </button>
          </div>
          <div className="field">
            <label>Clause</label>
            <input type="text" value={r.clause} onChange={(e) => setRule(i, { clause: e.target.value })} maxLength={120} placeholder="Term of confidentiality" aria-label={`Clause ${i + 1}`} />
          </div>
          <div className="grid3">
            <div className="field">
              <label>Preferred</label>
              <textarea value={r.preferred} onChange={(e) => setRule(i, { preferred: e.target.value })} rows={3} maxLength={2000} placeholder="2 years after disclosure." aria-label={`Preferred ${i + 1}`} />
            </div>
            <div className="field">
              <label>Fallback</label>
              <textarea value={r.fallback} onChange={(e) => setRule(i, { fallback: e.target.value })} rows={3} maxLength={2000} placeholder="Up to 3 years." aria-label={`Fallback ${i + 1}`} />
            </div>
            <div className="field">
              <label>Never OK</label>
              <textarea value={r.never} onChange={(e) => setRule(i, { never: e.target.value })} rows={3} maxLength={2000} placeholder="Perpetual obligations." aria-label={`Never ${i + 1}`} />
            </div>
          </div>
          <div className="field">
            <label>Sample wording</label>
            <textarea value={r.sample} onChange={(e) => setRule(i, { sample: e.target.value })} rows={2} maxLength={4000} placeholder="The obligations in this Section last for two (2) years after each disclosure." aria-label={`Sample ${i + 1}`} />
          </div>
        </div>
      ))}
      <button className="btn ghost sm" type="button" onClick={() => setRules((l) => [...l, { ...EMPTY_RULE }])} data-testid="pb-add-rule">
        <Plus size={14} /> Add rule
      </button>

      {people.length > 0 && (
        <div className="field pb-gap">
          <label>Who else can change it</label>
          <p className="muted small flush">
            Owners, admins and the author can always change it. Everyone in the firm can use it.
          </p>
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
          {busy ? "Saving..." : "Save playbook"}
        </button>
      </div>

      {drafting && (
        <DraftFromExamples
          files={files}
          contractType={contractType}
          onClose={() => setDrafting(false)}
          onUse={(list) => {
            setRules((current) => [...current.filter((r) => r.clause.trim()), ...list]);
            setDrafting(false);
          }}
        />
      )}
    </div>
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
  const [keep, setKeep] = useState<boolean[]>([]);
  const shown = files.filter((f) => !filter || `${f.filename} ${f.vault_name}`.toLowerCase().includes(filter.toLowerCase()));

  async function draft() {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ rules: DraftedRule[] }>("/api/playbooks/draft", { body: { documentIds: picked, contractType } });
      setDrafted(r.rules);
      setKeep(r.rules.map(() => true));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="modal wide" role="dialog" aria-label="Draft from signed contracts" onMouseDown={(e) => e.stopPropagation()}>
        <div className="row">
          <h3>Draft from signed contracts</h3>
          <span className="spacer" />
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>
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
            <div className="modal-actions">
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
          <>
            {!drafted.length && <div className="alert info">No rules could be drafted from these files.</div>}
            <div className="edit-list">
              {drafted.map((r, i) => (
                <div key={i} className={`edit-item ${keep[i] ? "on" : ""}`} data-testid="pb-drafted">
                  <div className="edit-head">
                    <strong>{r.clause}</strong>
                    <span className="spacer" />
                    <div className="seg">
                      <button className={keep[i] ? "on" : ""} onClick={() => setKeep((k) => k.map((x, j) => (j === i ? true : x)))}>
                        <Check size={13} /> Keep
                      </button>
                      <button className={keep[i] ? "" : "on"} onClick={() => setKeep((k) => k.map((x, j) => (j === i ? false : x)))}>
                        <X size={13} /> Drop
                      </button>
                    </div>
                  </div>
                  {r.preferred && <div className="small"><b>Preferred:</b> {r.preferred}</div>}
                  {r.fallback && <div className="small"><b>Fallback:</b> {r.fallback}</div>}
                  {r.never && <div className="small"><b>Never OK:</b> {r.never}</div>}
                  {r.sources.map((s, j) => (
                    <div key={j} className="pb-quote">
                      “{s.quote.slice(0, QUOTE_PREVIEW)}” — {s.filename}
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div className="modal-actions">
              <button className="btn secondary" onClick={() => setDrafted(null)}>
                Back
              </button>
              <span className="spacer" />
              <button
                className="btn"
                disabled={!keep.some(Boolean)}
                data-testid="pb-draft-use"
                onClick={() => onUse(drafted.filter((_, i) => keep[i]).map(({ clause, preferred, fallback, never, sample }) => ({ clause, preferred, fallback, never, sample })))}
              >
                Add {keep.filter(Boolean).length} rules
              </button>
            </div>
          </>
        )}
      </div>
    </div>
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
    <div className="inline-form">
      {error && <div className="alert error">{error}</div>}
      <select value={vaultId} onChange={(e) => setVaultId(e.target.value)} aria-label="Vault to check">
        {vaults.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </select>
      <button className="btn secondary" onClick={make} disabled={busy || !vaultId} data-testid="pb-table">
        {busy ? "Making table..." : "Check every file as a review table"}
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
  edit: { find: string; replace: string; reason: string; found: boolean } | null;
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
  const [accepted, setAccepted] = useState<boolean[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ documentId: string; filename: string } | null>(null);
  const [checked, setChecked] = useState("");

  async function run() {
    setBusy("run");
    setError("");
    setSaved(null);
    try {
      const r = await api<{ results: RuleResult[] }>(`/api/playbooks/${playbookId}/review`, { body: { documentId } });
      setResults(r.results);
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
    .map(({ r }) => ({ find: r.edit?.find ?? "", replace: r.edit?.replace ?? "", reason: r.edit?.reason ?? "" }));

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

  async function download() {
    setBusy("download");
    setError("");
    try {
      await downloadPost(`/api/documents/${documentId}/redline`, { edits: chosen }, `${filename} (Whitlock redline).docx`);
      await sendChoices();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function save() {
    setBusy("save");
    setError("");
    try {
      setSaved(await api<{ documentId: string; filename: string }>(`/api/documents/${documentId}/redline`, { body: { edits: chosen, save: true } }));
      await sendChoices();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  function close() {
    setOpen(false);
    setResults(null);
    setError("");
    setSaved(null);
  }

  if (!open) {
    return (
      <button className="btn secondary" onClick={() => setOpen(true)} data-testid="pb-check-open">
        <BookCheck size={15} /> Check against playbook
      </button>
    );
  }

  const counts = (results ?? []).reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {});

  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal wide" role="dialog" aria-label="Check against playbook" onMouseDown={(e) => e.stopPropagation()}>
        <div className="row">
          <h3>Check against playbook</h3>
          <span className="spacer" />
          <button className="icon-btn" onClick={close} aria-label="Close">
            <X size={17} />
          </button>
        </div>
        {error && <div className="alert error">{error}</div>}
        {!playbooks.length && (
          <div className="alert info">
            Your firm has no playbooks yet. <Link href="/library/playbooks/new">Make one</Link>.
          </div>
        )}
        {playbooks.length > 0 && !results && (
          <>
            <div className="field">
              <label htmlFor="pb-pick">Playbook</label>
              <select id="pb-pick" value={playbookId} onChange={(e) => setPlaybookId(e.target.value)}>
                {playbooks.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="modal-actions">
              <button className="btn secondary" onClick={close}>
                Cancel
              </button>
              <button className="btn" onClick={run} disabled={!playbookId || !!busy} data-testid="pb-check-run">
                {busy === "run" ? "Checking each rule..." : "Check"}
              </button>
            </div>
          </>
        )}
        {results && (
          <>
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
                      <div className="seg">
                        <button className={accepted[i] ? "on" : ""} onClick={() => setAccepted((a) => a.map((x, j) => (j === i ? true : x)))}>
                          <Check size={13} /> Fix
                        </button>
                        <button className={accepted[i] ? "" : "on"} onClick={() => setAccepted((a) => a.map((x, j) => (j === i ? false : x)))}>
                          <X size={13} /> Leave
                        </button>
                      </div>
                    )}
                  </div>
                  {r.quote && <div className="pb-quote">“{r.quote}”</div>}
                  <div className="small">{r.reason}</div>
                  {r.edit?.found && (
                    <div className="edit-diff">
                      {diffWords(r.edit.find, r.edit.replace).map((part, j) => {
                        if (part.removed) return <del key={j}>{part.value}</del>;
                        if (part.added) return <ins key={j}>{part.value}</ins>;
                        return <span key={j}>{part.value}</span>;
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
            {saved && (
              <div className="alert success">
                Saved as <Link href={`/vault/${vaultId}/documents/${saved.documentId}`}>{saved.filename}</Link>.
              </div>
            )}
            <div className="modal-actions">
              <button className="btn secondary" onClick={() => setResults(null)} disabled={!!busy}>
                Back
              </button>
              <span className="spacer" />
              <span className="muted small">{chosen.length} {chosen.length === 1 ? "fix" : "fixes"} picked</span>
              {canEdit && (
                <button className="btn secondary" onClick={save} disabled={!chosen.length || !!busy || !!saved} data-testid="pb-fix-save">
                  <Archive size={14} /> {saved ? "Saved" : "Save fixes to Vault"}
                </button>
              )}
              <button className="btn" onClick={download} disabled={!chosen.length || !!busy}>
                <Download size={14} /> Download Word
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
