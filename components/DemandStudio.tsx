"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, Circle, CircleCheck, ClipboardCheck, Download, FileText, HandCoins, PenLine, Quote, RotateCcw, Sparkles, Stethoscope, TriangleAlert, Umbrella, X } from "lucide-react";
import { api } from "@/lib/client";
import { changedFiles, demandChecks, type DemandSection, type DemandSource, type SectionStatus, type Tone } from "@/lib/demand-check";
import { dollarsAndCents } from "@/lib/money";
import { datedLink } from "@/lib/typed-day";
import { Crumbs } from "./Crumbs";
import { EmptyState } from "./EmptyState";
import { ToolMenu } from "./ToolMenu";
import { DocPanel } from "./DocPanel";
import { Markdown } from "./Markdown";
import { useAction } from "./Matters";
import { confirmBox } from "./Confirm";
import { useToday } from "./useToday";

const STATUS_LABEL: Record<SectionStatus, string> = { empty: "Not started", draft: "Draft", approved: "Approved" };
const REWRITES: { tone: Tone; label: string }[] = [
  { tone: "persuasive", label: "More persuasive" },
  { tone: "concise", label: "More concise" },
];
const EDIT_ROWS = 16;

function StatusIcon({ status }: { status: SectionStatus }) {
  if (status === "approved") return <CircleCheck size={15} className="studio-ok" />;
  return status === "draft" ? <PenLine size={15} /> : <Circle size={15} className="muted" />;
}

/** The record a citation points to. When its file has changed or is gone, this shows the quote as it was cited. */
function SourcePanel({ source, vaultId, version, onClose }: { source: DemandSource; vaultId: string; version: number | undefined; onClose: () => void }) {
  if (version === source.version) return <DocPanel target={{ ...source, vaultId }} onClose={onClose} />;
  const gone = version === undefined;
  return (
    <div className="docview" data-testid="studio-old-source">
      <div className="docview-head">
        <div className="t ellipsis">
          {source.filename}
          {source.page && <span className="muted"> · page {source.page}</span>}
        </div>
        <span className="spacer" />
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close document">
          <X size={17} />
        </button>
      </div>
      <div className="docview-body">
        <div className="alert warn">{gone ? "This file is no longer in the Vault." : "This file has changed since you cited it."} Here&apos;s the quote as it was cited.</div>
        <blockquote className="quote studio-quote">{source.quote}</blockquote>
        {!gone && (
          <a className="btn secondary sm" href={`/api/documents/${source.documentId}/versions/${source.version}/file`}>
            <Download size={14} /> Download the version you cited
          </a>
        )}
      </div>
    </div>
  );
}

function Amount({ matterId, amount, canEdit, onSaved }: { matterId: string; amount: string | null; canEdit: boolean; onSaved: (amount: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const { busy, error, run } = useAction();
  const save = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = new FormData(e.currentTarget).get("amount");
    void run(async () => {
      const r = await api<{ amount: string | null }>(`/api/matters/${matterId}/demand`, { method: "PATCH", body: { amount: value } });
      onSaved(r.amount);
      setOpen(false);
    });
  };
  if (!open)
    return (
      <>
        <b data-testid="studio-amount">{amount ? dollarsAndCents(Number(amount)) : "Not set"}</b>
        {canEdit && (
          <button type="button" className="btn ghost sm" onClick={() => setOpen(true)} data-testid="studio-amount-edit">
            {amount ? "Change" : "Set amount"}
          </button>
        )}
      </>
    );
  return (
    <form onSubmit={save} className="studio-amount">
      <input type="text" name="amount" aria-label="Demand amount" defaultValue={amount ?? ""} placeholder="e.g. $95,000" maxLength={30} autoFocus autoComplete="off" />
      <button type="submit" className="btn sm" disabled={busy}>
        Save
      </button>
      <button type="button" className="btn ghost sm" onClick={() => setOpen(false)}>
        Cancel
      </button>
      {error && <span className="error-text small">{error}</span>}
    </form>
  );
}

type Cite = { sectionId: string; n: number };
type SectionProps = {
  s: DemandSection;
  number: number;
  canEdit: boolean;
  /** True while anything in the letter is being drafted or saved. */
  locked: boolean;
  /** True while this section is being drafted. */
  drafting: boolean;
  cite: Cite | null;
  onCite: (c: Cite) => void;
  onDraft: (s: DemandSection, tone: Tone, instruction?: string) => Promise<boolean>;
  onChange: (s: DemandSection) => void;
};

function SectionEditor({ s, onChange, onClose }: { s: DemandSection; onChange: (s: DemandSection) => void; onClose: () => void }) {
  // The text and revision from when editing began. If someone else saves first, the server says so and this text stays put.
  const [start] = useState(s);
  const [text, setText] = useState(s.body);
  const { busy, error, run } = useAction();
  const save = () =>
    run(async () => {
      const r = await api<{ section: DemandSection }>(`/api/demand-sections/${s.id}`, { method: "PATCH", body: { body: text, revision: start.revision } });
      onChange(r.section);
      onClose();
    });
  return (
    <>
      <textarea value={text} rows={EDIT_ROWS} onChange={(e) => setText(e.target.value)} aria-label={`${s.title} text`} data-testid="studio-text" autoFocus />
      <div className="muted small studio-hint">Citation marks like [2] stay linked to their source. If you delete one, its source goes too.</div>
      {error && <div className="alert error">{error}</div>}
      <div className="studio-actions">
        <button type="button" className="btn sm" onClick={save} disabled={busy} data-testid="studio-save">
          {busy ? "Saving..." : "Save"}
        </button>
        <button type="button" className="btn ghost sm" onClick={onClose}>
          Cancel
        </button>
      </div>
    </>
  );
}

function SectionActions({ s, locked, onDraft, onChange, onEdit }: Pick<SectionProps, "s" | "locked" | "onDraft" | "onChange"> & { onEdit: () => void }) {
  const [custom, setCustom] = useState(false);
  const [instruction, setInstruction] = useState("");
  const { busy, error, run } = useAction();
  const off = locked || busy;
  const send = (path: string, method: string, body: Record<string, unknown>) =>
    run(async () => onChange((await api<{ section: DemandSection }>(`/api/demand-sections/${s.id}${path}`, { method, body: { ...body, revision: s.revision } })).section));
  const rewrite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await onDraft(s, "standard", instruction))) return;
    setInstruction("");
    setCustom(false);
  };
  return (
    <>
      <div className="studio-actions">
        {s.status === "approved" ? (
          <button type="button" className="btn secondary sm" disabled={off} onClick={() => send("", "PATCH", { status: "draft" })} data-testid="studio-reopen">
            Reopen
          </button>
        ) : (
          <button type="button" className="btn sm" disabled={off} onClick={() => send("", "PATCH", { status: "approved" })} data-testid="studio-approve">
            <Check size={14} /> Approve
          </button>
        )}
        <button type="button" className="btn secondary sm" disabled={off} onClick={onEdit} data-testid="studio-edit">
          <PenLine size={14} /> Edit
        </button>
        {s.canUndo && (
          <button type="button" className="btn secondary sm" disabled={off} onClick={() => send("/undo", "POST", {})} data-testid="studio-undo">
            <RotateCcw size={14} /> Undo
          </button>
        )}
        <span className="studio-rewrite" role="group" aria-label="Rewrite this section">
          <button type="button" className="btn ghost sm" disabled={off} onClick={() => onDraft(s, "standard")} data-testid="studio-redraft">
            <Sparkles size={14} /> Redraft
          </button>
          {REWRITES.map((r) => (
            <button type="button" key={r.tone} className="btn ghost sm" disabled={off} onClick={() => onDraft(s, r.tone)} data-testid={`studio-${r.tone}`}>
              {r.label}
            </button>
          ))}
          <button type="button" className="btn ghost sm" disabled={off} aria-expanded={custom} onClick={() => setCustom(!custom)} data-testid="studio-custom">
            Ask for a change
          </button>
        </span>
      </div>
      {custom && (
        <form onSubmit={rewrite} className="studio-custom">
          <input
            type="text"
            aria-label="What should change"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="e.g. Mention the six weeks of missed work"
            maxLength={1000}
            autoFocus
            data-testid="studio-instruction"
          />
          <button type="submit" className="btn sm" disabled={off || !instruction.trim()}>
            Rewrite
          </button>
        </form>
      )}
      {error && <div className="alert error">{error}</div>}
    </>
  );
}

function LetterSection({ s, number, canEdit, locked, drafting, cite, onCite, onDraft, onChange }: SectionProps) {
  const [editing, setEditing] = useState(false);
  return (
    <section className={`card studio-section ${s.body || editing ? "" : "blank"}`} id={`section-${s.key}`} data-testid={`studio-section-${s.key}`} data-status={s.status}>
      <div className="card-head">
        <h2>
          {number}. {s.title}
        </h2>
        {(s.body || !canEdit) && (
          <span className={`pill ${s.status === "approved" ? "green" : ""}`} data-testid="studio-status">
            {STATUS_LABEL[s.status]}
          </span>
        )}
        {canEdit && !editing && !s.body && (
          <div className="studio-actions">
            <button type="button" className="btn secondary sm" disabled={locked} onClick={() => setEditing(true)} data-testid="studio-edit">
              <PenLine size={14} /> Write it
            </button>
            <button type="button" className="btn sm" disabled={locked} onClick={() => onDraft(s, "standard")} data-testid="studio-draft">
              <Sparkles size={14} /> Draft it
            </button>
          </div>
        )}
      </div>
      {editing && <SectionEditor s={s} onChange={onChange} onClose={() => setEditing(false)} />}
      {!editing && s.body && (
        <Markdown
          text={s.body}
          known={new Set(s.sources.map((_, i) => i + 1))}
          cite={(n, key) => {
            const source = s.sources[n - 1];
            if (!source) return <span key={key}>[{n}]</span>;
            const where = `${source.filename}${source.page ? `, page ${source.page}` : ""}`;
            const on = cite?.sectionId === s.id && cite.n === n;
            return (
              <button key={key} type="button" className={`cite ${on ? "on" : ""}`} title={where} aria-label={`Source ${n}: ${where}`} onClick={() => onCite({ sectionId: s.id, n })}>
                {n}
              </button>
            );
          }}
        />
      )}
      {drafting && (
        <div className="step-line" role="status">
          <span className="spin" /> Writing this section...
        </div>
      )}
      {canEdit && !editing && s.body && <SectionActions s={s} locked={locked} onDraft={onDraft} onChange={onChange} onEdit={() => setEditing(true)} />}
    </section>
  );
}

export type StudioProps = {
  matterId: string;
  matterName: string;
  vaultId: string;
  sections: DemandSection[];
  amount: string | null;
  policyLimit: string | null;
  specialsTotal: number;
  factCount: number;
  unchecked: number;
  /** Bills in the total with no date. */
  undated: number;
  versions: Record<string, number>;
  canEdit: boolean;
};

/** Write a demand letter: draft each section from the records, check its sources, edit and approve it. */
export function DemandStudio(props: StudioProps) {
  const { matterId, matterName, vaultId, versions, canEdit } = props;
  const [sections, setSections] = useState(props.sections);
  const [amount, setAmount] = useState(props.amount);
  const [drafting, setDrafting] = useState<string | null>(null);
  const [cite, setCite] = useState<Cite | null>(null);
  const [showCheck, setShowCheck] = useState(false);
  const { busy, error, run } = useAction();
  const working = useRef(false);
  const today = useToday();

  // Keep whichever copy of each section is newer: the page's or the one just saved here.
  useEffect(() => {
    setSections((mine) => props.sections.map((s) => mine.find((m) => m.id === s.id && m.revision > s.revision) ?? s));
  }, [props.sections]);

  const change = (next: DemandSection) => setSections((all) => all.map((s) => (s.id === next.id ? next : s)));
  const draftOne = async (s: DemandSection, tone: Tone, instruction: string) => {
    setDrafting(s.id);
    const r = await api<{ section: DemandSection }>(`/api/demand-sections/${s.id}/draft`, { body: { tone, instruction, revision: s.revision } });
    change(r.section);
  };
  /** Draft some sections one at a time, stopping at the first error. */
  const draft = async (list: DemandSection[], tone: Tone, instruction = ""): Promise<boolean> => {
    if (working.current) return false;
    if (list.some((s) => s.status === "approved") && !(await confirmBox("Redraft an approved section? This replaces the text and sends it back to draft. You can undo it.", "Redraft"))) return false;
    working.current = true;
    let done = false;
    await run(async () => {
      await list.reduce(async (prev, s) => {
        await prev;
        await draftOne(s, tone, instruction);
      }, Promise.resolve());
      done = true;
    });
    working.current = false;
    setDrafting(null);
    return done;
  };

  const empty = sections.filter((s) => !s.body);
  const approved = sections.filter((s) => s.status === "approved").length;
  const checks = demandChecks(sections, {
    amount: amount === null ? null : Number(amount),
    policyLimit: props.policyLimit === null ? null : Number(props.policyLimit),
    specialsTotal: props.specialsTotal,
    unchecked: props.unchecked,
    undated: props.undated,
    changedFiles: changedFiles(sections, versions),
  });
  const issues = checks.filter((c) => !c.ok).length;
  const source = cite && sections.find((s) => s.id === cite.sectionId)?.sources[cite.n - 1];

  return (
    <div className={`thread studio ${source ? "with-doc" : ""}`}>
      <div className="studio-main">
        <div className="page">
          <div className="topbar wrap">
            <Crumbs path={[{ href: `/matters/${matterId}`, label: matterName }]} />
            <span className="spacer" />
            <button type="button" className="btn secondary" onClick={() => setShowCheck(!showCheck)} aria-expanded={showCheck} data-testid="studio-check">
              <ClipboardCheck size={15} /> Check before sending
            </button>
            {empty.length < sections.length && (
              <ToolMenu main label="Download" icon={<Download size={15} />} testId="studio-download">
                <a className="btn secondary" href={datedLink(`/api/matters/${matterId}/demand/export`, today)} data-testid="studio-export">
                  <Quote size={15} /> With citations
                </a>
                <a className="btn secondary" href={datedLink(`/api/matters/${matterId}/demand/export?citations=0`, today)} data-testid="studio-plain">
                  <FileText size={15} /> Plain letter
                </a>
              </ToolMenu>
            )}
          </div>
          <div className="title-row">
            <h1 className="title">Demand letter</h1>
            <span className="title-meta" data-testid="studio-progress">
              {approved} of {sections.length} sections approved
            </span>
          </div>
          <div className="studio-facts">
            <span className="icon-link">
              <HandCoins size={15} aria-hidden /> Asking for <Amount matterId={matterId} amount={amount} canEdit={canEdit} onSaved={setAmount} />
            </span>
            <span className="icon-link">
              <Umbrella size={15} aria-hidden /> Policy limit <b>{props.policyLimit ? dollarsAndCents(Number(props.policyLimit)) : "Not set"}</b>
            </span>
            <span className="icon-link">
              <Stethoscope size={15} aria-hidden /> Medical specials <b>{dollarsAndCents(props.specialsTotal)}</b>
            </span>
          </div>
          {showCheck && (
            <div className="card studio-check" data-testid="studio-checks">
              <h2>{issues ? `${issues} ${issues === 1 ? "thing" : "things"} to look at before you send this` : "Ready to send"}</h2>
              <ul>
                {checks.map((c) => (
                  <li key={c.text}>
                    {c.ok ? <Check size={15} className="studio-ok" aria-label="Done" /> : <TriangleAlert size={15} className="studio-warn" aria-label="To do" />} {c.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!props.factCount && (
            <div className="alert warn">
              No facts have been read from the records yet, so a draft has nothing to cite. It helps to read the records on the <Link href={`/matters/${matterId}`}>matter page</Link> first.
            </div>
          )}
          {error && <div className="alert error">{error}</div>}
          <div className="studio-body">
            <nav className="studio-nav" aria-label="Letter sections">
              {sections.map((s) => (
                <a key={s.id} href={`#section-${s.key}`} title={STATUS_LABEL[s.status]}>
                  <StatusIcon status={s.status} /> {s.title}
                </a>
              ))}
              {canEdit && empty.length > 1 && (
                <button type="button" className="btn secondary sm" disabled={busy} onClick={() => draft(empty, "standard")} data-testid="studio-draft-all">
                  <Sparkles size={14} /> {busy && drafting ? "Drafting..." : "Draft empty sections"}
                </button>
              )}
            </nav>
            <div className="studio-letter">
              {!sections.length && <EmptyState figure="letter" title="Nobody has started this letter yet" />}
              {sections.map((s, i) => (
                <LetterSection
                  key={s.id}
                  s={s}
                  number={i + 1}
                  canEdit={canEdit}
                  locked={busy}
                  drafting={drafting === s.id}
                  cite={cite}
                  onCite={setCite}
                  onDraft={(section, tone, instruction) => draft([section], tone, instruction)}
                  onChange={change}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
      {source && <SourcePanel source={source} vaultId={vaultId} version={versions[source.documentId]} onClose={() => setCite(null)} />}
    </div>
  );
}
