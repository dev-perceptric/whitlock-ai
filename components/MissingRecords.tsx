"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileCheck2, X } from "lucide-react";
import { api } from "@/lib/client";
import type { InjuryRecords as Records } from "@/lib/injury";
import type { MissingItem } from "@/lib/missing-records";
import { Choices } from "./Choices";
import { EmptyState } from "./EmptyState";
import { factDate, SourceLink } from "./Facts";
import { useAction } from "./Matters";
import { Select } from "./Select";
import { Wizard, type WizardStep } from "./Wizard";

type Decision = "covered" | "not_needed";
const REASON_MAX = 300;

/** Settle one line: a file covers it, or it is not needed. */
function Settle({ matterId, item, files, onClose }: { matterId: string; item: MissingItem; files: Records["files"]; onClose: () => void }) {
  const router = useRouter();
  const [status, setStatus] = useState<Decision>("covered");
  const [file, setFile] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setBusy(true);
    setError("");
    try {
      await api(`/api/matters/${matterId}/missing`, { body: { keys: item.keys, status, ...(status === "covered" ? { document_id: file } : { reason }) } });
      onClose();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const pickFile: WizardStep = {
    name: "File",
    title: "Which file covers it?",
    hint: "Not in the list? Add it to the records Vault and read it. If it fills the gap, this line closes on its own.",
    check: () => (file ? "" : "Please pick a file."),
    body: (
      <div className="field">
        <label htmlFor="missing-file">File</label>
        <Select id="missing-file" value={file} onChange={setFile} placeholder="Pick a file" options={files.map((f) => ({ value: f.id, label: f.filename }))} data-testid="missing-file" />
      </div>
    ),
  };
  const giveReason: WizardStep = {
    name: "Reason",
    title: "Why isn't it needed?",
    hint: "Your team will see this later, so a short reason saves them asking.",
    check: () => (reason.trim() ? "" : "Please add a short reason."),
    body: (
      <div className="field">
        <label htmlFor="missing-reason">Reason</label>
        <textarea id="missing-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={REASON_MAX} placeholder="The client never went to this appointment" aria-required="true" />
      </div>
    ),
  };
  return (
    <Wizard
      title="Settle a missing record"
      finish="Save"
      finishing="Saving..."
      busy={busy}
      error={error}
      onFinish={() => void save()}
      onClose={onClose}
      figure="binder"
      data-testid="missing-form"
      steps={[
        {
          name: "Decision",
          title: item.title,
          hint: item.why,
          body: (
            <Choices
              label="What to do"
              value={status}
              onChange={setStatus}
              options={[
                { value: "covered", label: "A file covers it", hint: "It's already in the Vault, under another name or date.", icon: FileCheck2 },
                { value: "not_needed", label: "It isn't needed", hint: "Take it off the list and say why.", icon: X },
              ]}
            />
          ),
        },
        status === "covered" ? pickFile : giveReason,
      ]}
    />
  );
}

function SettledLine({ matterId, s, canEdit }: { matterId: string; s: Records["settled"][number]; canEdit: boolean }) {
  const { busy, error, run } = useAction();
  return (
    <div className="row small missing-done" data-testid="missing-settled">
      <div className="grow">
        <div>{s.label}</div>
        <div className="muted">
          {s.status === "covered" ? `Covered by ${s.filename}` : `Not needed: ${s.reason}`} · {s.by}, {factDate({ happened_on: s.on, date_text: "" })}
        </div>
      </div>
      {canEdit && (
        <button type="button" className="btn ghost sm" disabled={busy} onClick={() => run(async () => void (await api(`/api/matters/${matterId}/missing`, { method: "DELETE", body: { keys: s.keys } })))}>
          Put back
        </button>
      )}
      {error && <span className="error-text">{error}</span>}
    </div>
  );
}

/** Records the file points to and does not hold, each with the page that says so. */
export function MissingRecords({ matterId, records, canEdit }: { matterId: string; records: Records; canEdit: boolean }) {
  const [settling, setSettling] = useState<MissingItem | null>(null);
  const { missing, settled, unread } = records;
  const unreadNote = unread > 0 && `${unread} ${unread === 1 ? "file hasn't" : "files haven't"} been read yet, so this list may change.`;
  return (
    <>
      {!missing.length && (
        <EmptyState figure="binder" title={records.count ? "Nothing looks missing" : "Nothing to compare yet"}>
          <p>{unreadNote || (records.count ? "Everything these records point to is here. It still helps to ask your client who else they saw." : "Add the medical records to the Vault and read them. Whitlock then lists what they point to and you don't have.")}</p>
        </EmptyState>
      )}
      {missing.length > 0 && (
        <>
          <p className="small muted">These records point to things that aren&apos;t in the file. {unreadNote}</p>
          <ul className="missing-list" data-testid="missing-list">
            {missing.map((m) => (
              <li key={m.keys[0]} className="missing-item">
                <div className="grow">
                  <b>{m.title}</b>
                  <p>{m.why}</p>
                  <div className="missing-sources">
                    {m.sources.map((s) => (
                      <SourceLink key={`${s.document_id}-${s.page}`} vaultId={records.vaultId} f={s} />
                    ))}
                  </div>
                </div>
                {canEdit && (
                  <button type="button" className="btn secondary sm" onClick={() => setSettling(m)} aria-label={`Settle: ${m.title}`} data-testid="missing-settle">
                    Settle
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {settled.length > 0 && (
        <div className="missing-settled">
          <b className="small">Settled</b>
          {settled.map((s) => (
            <SettledLine key={s.keys[0]} matterId={matterId} s={s} canEdit={canEdit} />
          ))}
        </div>
      )}
      {settling && <Settle matterId={matterId} item={settling} files={records.files} onClose={() => setSettling(null)} />}
    </>
  );
}
