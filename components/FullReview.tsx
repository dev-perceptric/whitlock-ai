"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Download, FileText, ScanSearch, X } from "lucide-react";
import { diffWords } from "diff";
import { api, downloadPost } from "@/lib/client";

type Severity = "high" | "medium" | "low";
type Source = "playbook" | "risk" | "proofread";
export type ReviewIssue = {
  id: string;
  source: Source;
  severity: Severity;
  title: string;
  quote: string;
  reason: string;
  edit: { find: string; replace: string; reason: string; found: boolean } | null;
  ruleId: string | null;
  usuallySkipped?: boolean;
};
type Result = { reviewId: string; issues: ReviewIssue[]; playbook: { id: string; name: string } | null };

const SEVERITY_PILL: Record<Severity, string> = { high: "red", medium: "amber", low: "" };
const SEVERITY_LABEL: Record<Severity, string> = { high: "High", medium: "Medium", low: "Low" };
export const SOURCE_LABEL: Record<Source, string> = { playbook: "Playbook", risk: "Risk", proofread: "Proofread" };
const FILTERS: ("all" | Source)[] = ["all", "playbook", "risk", "proofread"];

export function EditDiff({ find, replace }: { find: string; replace: string }) {
  return (
    <div className="edit-diff">
      {diffWords(find, replace).map((part, j) => {
        if (part.removed) return <del key={j}>{part.value}</del>;
        if (part.added) return <ins key={j}>{part.value}</ins>;
        return <span key={j}>{part.value}</span>;
      })}
    </div>
  );
}

export function FullReview({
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
  const [playbookId, setPlaybookId] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [accepted, setAccepted] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<"all" | Source>("all");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ documentId: string; filename: string } | null>(null);

  async function act(name: string, fn: () => Promise<void>) {
    setBusy(name);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  const run = () =>
    act("run", async () => {
      setSaved(null);
      const r = await api<Result>(`/api/documents/${documentId}/full-review`, { body: { playbookId: playbookId || undefined } });
      setResult(r);
      setAccepted(Object.fromEntries(r.issues.map((i) => [i.id, !!i.edit?.found && !i.usuallySkipped])));
      router.refresh();
    });

  const issues = result?.issues ?? [];
  const fixable = issues.filter((i) => i.edit?.found);
  const chosen = fixable.filter((i) => accepted[i.id]).map((i) => ({ find: i.edit?.find ?? "", replace: i.edit?.replace ?? "", reason: i.edit?.reason ?? "" }));

  /** Count playbook fixes applied or skipped. Best effort. */
  async function sendChoices() {
    const choices = fixable.filter((i) => i.source === "playbook" && i.ruleId).map((i) => ({ ruleId: i.ruleId, accepted: !!accepted[i.id] }));
    if (!choices.length || !result?.playbook) return;
    try {
      await api(`/api/playbooks/${result.playbook.id}/choices`, { body: { documentId, choices } });
    } catch {
      // The redline matters more than the count.
    }
  }

  const download = () =>
    act("download", async () => {
      await downloadPost(`/api/documents/${documentId}/redline`, { edits: chosen }, `${filename} (Whitlock redline).docx`);
      await sendChoices();
    });
  const save = () =>
    act("save", async () => {
      setSaved(await api<{ documentId: string; filename: string }>(`/api/documents/${documentId}/redline`, { body: { edits: chosen, save: true } }));
      await sendChoices();
      router.refresh();
    });

  function close() {
    setOpen(false);
    setResult(null);
    setSaved(null);
    setError("");
  }

  if (!open) {
    return (
      <button className="btn" onClick={() => setOpen(true)} data-testid="full-review-open">
        <ScanSearch size={15} /> Full review
      </button>
    );
  }

  const shown = issues.filter((i) => filter === "all" || i.source === filter);
  const count = (s: Severity) => issues.filter((i) => i.severity === s).length;
  const toggle = (id: string, on: boolean) => setAccepted((a) => ({ ...a, [id]: on }));

  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal wide" role="dialog" aria-label="Full review" onMouseDown={(e) => e.stopPropagation()}>
        <div className="row">
          <h3>Full review</h3>
          <span className="spacer" />
          <button className="icon-btn" onClick={close} aria-label="Close">
            <X size={17} />
          </button>
        </div>
        {error && <div className="alert error">{error}</div>}
        {!result && (
          <>
            <p className="small muted">Checks the firm&apos;s playbook, the risks for your client and the drafting (defined terms, cross-references, numbers, party names, exhibits and numbering) in one pass.</p>
            <div className="field">
              <label htmlFor="fr-playbook">Playbook</label>
              <select id="fr-playbook" value={playbookId} onChange={(e) => setPlaybookId(e.target.value)}>
                <option value="">Pick by contract type</option>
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
              <button className="btn" onClick={run} disabled={!!busy} data-testid="full-review-run">
                {busy === "run" ? "Reviewing..." : "Run full review"}
              </button>
            </div>
          </>
        )}
        {result && (
          <>
            <div className="row small" data-testid="full-review-summary">
              <span>
                {issues.length} {issues.length === 1 ? "issue" : "issues"}: {count("high")} high, {count("medium")} medium, {count("low")} low
              </span>
              <span className="muted">· {result.playbook ? `Playbook: ${result.playbook.name}` : "No playbook for this contract type"}</span>
            </div>
            <div className="seg" role="tablist" aria-label="Show">
              {FILTERS.map((f) => (
                <button key={f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>
                  {f === "all" ? "All" : SOURCE_LABEL[f]} ({f === "all" ? issues.length : issues.filter((i) => i.source === f).length})
                </button>
              ))}
            </div>
            <div className="edit-list">
              {shown.map((i) => (
                <div key={i.id} className={`edit-item ${accepted[i.id] ? "on" : ""}`} data-testid="fr-issue" data-source={i.source} data-severity={i.severity}>
                  <div className="edit-head">
                    <span className={`pill ${SEVERITY_PILL[i.severity]}`}>{SEVERITY_LABEL[i.severity]}</span>
                    <span className="small muted">{SOURCE_LABEL[i.source]}</span>
                    <strong>{i.title}</strong>
                    {i.usuallySkipped && <span className="pill">Usually skipped</span>}
                    <span className="spacer" />
                    {i.edit?.found && (
                      <div className="seg">
                        <button className={accepted[i.id] ? "on" : ""} onClick={() => toggle(i.id, true)}>
                          <Check size={13} /> Fix
                        </button>
                        <button className={accepted[i.id] ? "" : "on"} onClick={() => toggle(i.id, false)}>
                          <X size={13} /> Leave
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="small">{i.reason}</div>
                  {i.quote && !i.edit && <div className="pb-quote">“{i.quote}”</div>}
                  {i.edit?.found && <EditDiff find={i.edit.find} replace={i.edit.replace} />}
                </div>
              ))}
            </div>
            {saved && (
              <div className="alert success">
                Saved as <Link href={`/vault/${vaultId}/documents/${saved.documentId}`}>{saved.filename}</Link>.
              </div>
            )}
            <div className="modal-actions">
              <a className="btn secondary" href={`/api/full-reviews/${result.reviewId}/issues-list`} data-testid="fr-issues-list">
                <FileText size={15} /> Issues list (Word)
              </a>
              <button className="btn secondary" onClick={download} disabled={!chosen.length || !!busy}>
                <Download size={15} /> Download {chosen.length} {chosen.length === 1 ? "fix" : "fixes"}
              </button>
              {canEdit && (
                <button className="btn" onClick={save} disabled={!chosen.length || !!busy || !!saved} data-testid="fr-save">
                  {busy === "save" ? "Saving..." : "Save fixes as a new file"}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
