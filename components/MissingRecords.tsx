"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileCheck2, MailPlus, X } from "lucide-react";
import { api } from "@/lib/client";
import type { InjuryRecords as Records } from "@/lib/injury";
import type { MissingItem } from "@/lib/missing-records";
import { requestFor } from "@/lib/request-items";
import type { RecordRequest } from "@/lib/request-store";
import { showDay } from "@/lib/typed-day";
import { Choices } from "./Choices";
import { EmptyState } from "./EmptyState";
import { factDate, SourceLink } from "./Facts";
import { useAction } from "./Matters";
import { useRequest, type RequestSetup } from "./RequestWizard";
import { Select } from "./Select";
import { Wizard, type WizardStep } from "./Wizard";

type Decision = "covered" | "ask" | "not_needed";
const REASON_MAX = 300;

/** Settle one line: a file covers it, the provider gets a letter, or it is not needed. */
function Settle({ setup, item, onClose, onAsked }: { setup: RequestSetup; item: MissingItem; onClose: () => void; onAsked: () => void }) {
  const { matterId, records } = setup;
  const { files } = records;
  const request = useRequest(setup, item, onAsked);
  const asked = requestFor(records.requests, item);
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
  const asking = status === "ask";
  return (
    <Wizard
      title="Settle a missing record"
      finish={asking ? request.finish : "Save"}
      finishing={asking ? "Writing..." : "Saving..."}
      busy={busy || request.busy}
      error={asking ? request.error : error}
      onFinish={() => void (asking ? request.save() : save())}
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
                ...(asked ? [] : [{ value: "ask" as const, label: "Ask the provider for it", hint: "Whitlock writes the letter, and you send it.", icon: MailPlus }]),
                { value: "not_needed", label: "It isn't needed", hint: "Take it off the list and say why.", icon: X },
              ]}
            />
          ),
        },
        ...(asking ? request.steps : [status === "covered" ? pickFile : giveReason]),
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

/** Says when a letter already asks for a line. */
function Asked({ request }: { request?: RecordRequest }) {
  if (!request) return null;
  return <span className="pill blue">{request.status === "draft" ? "Letter drafted" : `Asked for, due ${showDay(request.due_on ?? "")}`}</span>;
}

/** Records the file points to and does not hold, each with the page that says so. */
export function MissingRecords({ setup, canEdit, onAsk, onAsked }: { setup: RequestSetup; canEdit: boolean; onAsk: () => void; onAsked: () => void }) {
  const { matterId, records } = setup;
  const [settling, setSettling] = useState<MissingItem | null>(null);
  const { missing, settled, unread, requests } = records;
  const canAsk = canEdit && missing.some((m) => !requestFor(requests, m));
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
          <div className="row request-top">
            <p className="grow small muted">These records point to things that aren&apos;t in the file. {unreadNote}</p>
            {canAsk && (
              <button type="button" className="btn sm" onClick={onAsk} data-testid="missing-request">
                <MailPlus size={14} /> Request records
              </button>
            )}
          </div>
          <ul className="missing-list" data-testid="missing-list">
            {missing.map((m) => (
              <li key={m.keys[0]} className="missing-item">
                <div className="grow">
                  <b>{m.title}</b> <Asked request={requestFor(requests, m)} />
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
      {settling && <Settle setup={setup} item={settling} onClose={() => setSettling(null)} onAsked={onAsked} />}
    </>
  );
}
