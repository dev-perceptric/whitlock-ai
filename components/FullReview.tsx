"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Download, FileText, ScanSearch, X } from "lucide-react";
import { EditDiff, NotPlaced, outEdit, SkippedEdits, useRedlineFile, type OutEdit, type PlacedEdit } from "./RedlineOut";
import { api } from "@/lib/client";
import { Select } from "./Select";
import { Panel } from "./Wizard";

type Severity = "high" | "medium" | "low";
type Source = "playbook" | "risk" | "proofread";
export type ReviewIssue = {
  id: string;
  source: Source;
  severity: Severity;
  title: string;
  quote: string;
  reason: string;
  edit: PlacedEdit | null;
  ruleId: string | null;
  usuallySkipped?: boolean;
};
type Result = { reviewId: string; issues: ReviewIssue[]; playbook: { id: string; name: string } | null };

const SEVERITY_PILL: Record<Severity, string> = { high: "red", medium: "amber", low: "" };
const SEVERITY_LABEL: Record<Severity, string> = { high: "High", medium: "Medium", low: "Low" };
export const SOURCE_LABEL: Record<Source, string> = { playbook: "Playbook", risk: "Risk", proofread: "Proofread" };
const FILTERS: ("all" | Source)[] = ["all", "playbook", "risk", "proofread"];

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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    try {
      const r = await api<Result>(`/api/documents/${documentId}/full-review`, { body: { playbookId: playbookId || undefined } });
      setResult(r);
      setAccepted(Object.fromEntries(r.issues.map((i) => [i.id, !!i.edit?.found && !i.usuallySkipped])));
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const issues = result?.issues ?? [];
  const fixable = issues.filter((i) => i.edit?.found);
  const chosen = fixable.filter((i) => accepted[i.id]).flatMap((i) => (i.edit ? [outEdit(i.edit)] : []));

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

  function close() {
    setOpen(false);
    setResult(null);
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
    <Panel title="Full review" onClose={close} wide>
      {error && <div className="alert error">{error}</div>}
      {!result && (
        <>
          <p className="small muted">Checks the firm&apos;s playbook, the risks for your client and the drafting (defined terms, cross-references, numbers, party names, exhibits and numbering) in one pass.</p>
          <div className="field">
            <label htmlFor="fr-playbook">Playbook</label>
            <Select id="fr-playbook" value={playbookId} onChange={setPlaybookId} options={[{ value: "", label: "Pick by contract type" }, ...playbooks.map((p) => ({ value: p.id, label: p.name }))]} />
          </div>
          <div className="form-actions">
            <button className="btn secondary" onClick={close}>
              Cancel
            </button>
            <button className="btn" onClick={run} disabled={busy} data-testid="full-review-run">
              {busy ? "Reviewing..." : "Run full review"}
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
                  {i.edit && !i.edit.found && <NotPlaced why={i.edit.why} />}
                </div>
                <div className="small">{i.reason}</div>
                {i.quote && !i.edit?.found && <div className="pb-quote">“{i.quote}”</div>}
                {i.edit && <EditDiff find={i.edit.find} replace={i.edit.replace} />}
              </div>
            ))}
          </div>
          <FixesOut documentId={documentId} vaultId={vaultId} filename={filename} canEdit={canEdit} reviewId={result.reviewId} chosen={chosen} onOut={sendChoices} />
        </>
      )}
    </Panel>
  );
}

/** The issues list, and the picked fixes as a Word file with tracked changes. */
function FixesOut({ documentId, vaultId, filename, canEdit, reviewId, chosen, onOut }: { documentId: string; vaultId: string; filename: string; canEdit: boolean; reviewId: string; chosen: OutEdit[]; onOut: () => Promise<void> }) {
  const { busy, error, saved, done, leftOut, go } = useRedlineFile({ documentId, filename, chosen, onOut });
  return (
    <>
      {error && <div className="alert error space-top">{error}</div>}
      <SkippedEdits items={leftOut} />
      {saved && (
        <div className="alert success">
          Saved as <Link href={`/vault/${vaultId}/documents/${saved.documentId}`}>{saved.filename}</Link>.
        </div>
      )}
      <div className="form-actions">
        <a className="btn secondary" href={`/api/full-reviews/${reviewId}/issues-list`} data-testid="fr-issues-list">
          <FileText size={15} /> Issues list (Word)
        </a>
        <button className="btn secondary" onClick={() => go("download")} disabled={!chosen.length || !!busy}>
          <Download size={15} /> Download {chosen.length} {chosen.length === 1 ? "fix" : "fixes"}
        </button>
        {canEdit && (
          <button className="btn" onClick={() => go("save")} disabled={!chosen.length || !!busy || done} data-testid="fr-save">
            {done ? "Saved" : busy === "save" ? "Saving..." : "Save fixes as a new file"}
          </button>
        )}
      </div>
    </>
  );
}
