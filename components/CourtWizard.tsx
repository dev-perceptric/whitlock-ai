"use client";

import { useState } from "react";
import { FileText, ListOrdered } from "lucide-react";
import { caseProblem, courtProblem, EMPTY_COURT, linesIn, PAPER_LABEL, ROLES, signerProblem, titleProblem, type Court } from "@/lib/court-paper";
import { Choices } from "./Choices";
import { Suggest } from "./Suggest";
import { CheckList, Wizard, type WizardStep } from "./Wizard";

const SHORT_MAX = 200;
const LONG_MAX = 1200;
const SIGNER_KEY = "wl-court-signer";
const SIGNER_FIELDS = ["signer", "barNumber", "contact"] as const;

/** The signer's details from last time. They stay in this browser, so nobody types them twice. */
function lastSigner(): Partial<Court> {
  try {
    const saved = JSON.parse(localStorage.getItem(SIGNER_KEY) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(SIGNER_FIELDS.flatMap((k) => (typeof saved[k] === "string" ? [[k, saved[k]]] : [])));
  } catch {
    return {};
  }
}
function keepSigner(c: Court) {
  try {
    localStorage.setItem(SIGNER_KEY, JSON.stringify(Object.fromEntries(SIGNER_FIELDS.map((k) => [k, c[k]]))));
  } catch {
    // The browser blocks storage. The form still works, and starts empty next time.
  }
}

type FieldProps = { id: keyof Court; label: string; hint?: string; placeholder?: string; rows?: number; needed?: boolean; court: Court; set: (c: Court) => void };
function TextField({ id, label, hint, placeholder, rows, needed, court, set }: FieldProps) {
  const common = { id: `court-${id}`, value: court[id], placeholder, "aria-required": needed, onChange: (e: { target: { value: string } }) => set({ ...court, [id]: e.target.value }) };
  return (
    <div className="field">
      <label htmlFor={common.id}>{label}</label>
      {rows ? <textarea {...common} rows={rows} maxLength={LONG_MAX} /> : <input {...common} type="text" maxLength={SHORT_MAX} autoComplete="off" />}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

type SideProps = { names: "first" | "second"; role: "firstRole" | "secondRole"; label: string; placeholder: string; court: Court; set: (c: Court) => void };
function Side({ names, role, label, placeholder, court, set }: SideProps) {
  return (
    <div className="pair">
      <TextField id={names} label={label} rows={2} placeholder={placeholder} needed court={court} set={set} />
      <div className="field">
        <label htmlFor={`court-${role}`}>What the court calls them</label>
        <Suggest id={`court-${role}`} value={court[role]} onChange={(v) => set({ ...court, [role]: v })} suggestions={ROLES} maxLength={SHORT_MAX} />
      </div>
    </div>
  );
}

export type Part = { title: string; output: string };
type Props = { title: string; start: Court | null; parts?: Part[]; busy: boolean; error: string; onFinish: (court: Court, part: number) => void; onClose: () => void };

/** The questions that turn a draft into a court filing, ending with the Word file. */
export function CourtWizard({ title, start, parts = [], busy, error, onFinish, onClose }: Props) {
  const [court, set] = useState<Court>(() => start ?? { ...EMPTY_COURT, title: title.slice(0, SHORT_MAX), ...lastSigner() });
  const [part, setPart] = useState(Math.max(0, parts.length - 1));
  const california = court.paper === "california";
  const field = { court, set };

  const steps: WizardStep[] = [
    ...(parts.length > 1
      ? [{ name: "Part", title: "Which part goes to the court?", hint: "The other parts stay in Whitlock, so your notes don't end up in the filing.", body: <Choices label="Part" value={String(part)} onChange={(v) => setPart(Number(v))} options={parts.map((p, i) => ({ value: String(i), label: p.title }))} /> }]
      : []),
    {
      name: "Court",
      title: "Which court is it for?",
      check: () => courtProblem(court),
      body: (
        <>
          <Choices
            label="Kind of paper"
            value={court.paper}
            onChange={(paper) => set({ ...court, paper })}
            options={[
              { value: "standard", label: PAPER_LABEL.standard, hint: "Double-spaced, 12 point, 1 inch margins. A good start for federal courts and most states.", icon: FileText },
              { value: "california", label: PAPER_LABEL.california, hint: "28 numbered lines, for California state courts. Federal courts in California have their own rules.", icon: ListOrdered },
            ]}
          />
          <div className="court-gap" />
          <TextField id="court" label="Court name" rows={2} needed placeholder={california ? "Superior Court of the State of California\nCounty of Los Angeles" : "United States District Court\nSouthern District of New York"} {...field} />
        </>
      ),
    },
    {
      name: "Case",
      title: "What case is it?",
      hint: "Put each name on its own line.",
      check: () => caseProblem(court),
      body: (
        <>
          <Side names="first" role="firstRole" label="First side" placeholder="Maria Reyes, an individual" {...field} />
          <Side names="second" role="secondRole" label="Other side" placeholder="Harbor Lane Freight LLC" {...field} />
          <TextField id="caseNumber" label="Case number" hint="Leave this blank for a new case, and the filing leaves room for it." {...field} />
        </>
      ),
    },
    {
      name: "Paper",
      title: "What are you filing?",
      check: () => titleProblem(court),
      body: (
        <>
          <TextField id="title" label="Title of the paper" placeholder="Opposition to Motion to Dismiss" needed {...field} />
          <TextField id="judge" label="Judge" hint="Optional." {...field} />
          <TextField id="hearing" label="Hearing details" rows={3} placeholder={"Date: February 3, 2027\nTime: 9:00 a.m.\nDept.: 12"} hint="Optional. Many courts want these on the first page of a motion." {...field} />
        </>
      ),
    },
    {
      name: "Signer",
      title: "Who signs it?",
      hint: "Whitlock leaves the date and signature blank. It remembers these details in this browser for next time.",
      check: () => signerProblem(court),
      body: (
        <>
          <div className="pair">
            <TextField id="signer" label="Name" needed {...field} />
            <TextField id="barNumber" label="Bar number" {...field} />
          </div>
          <TextField id="contact" label="Firm, address, phone and email" rows={5} needed placeholder={"Reyes Law Group\n1 Court Square, Portland, OR 97201\n(555) 010-0100\ndana@example.com"} {...field} />
          <TextField id="client" label="Who they represent" placeholder="Plaintiff Maria Reyes" {...field} />
        </>
      ),
    },
    {
      name: "Check",
      title: "Does this look right?",
      hint: "Courts and judges often add rules on length, fonts and cover pages, so please check yours before you file. Source marks like [2] are left out of the Word file.",
      body: (go) => (
        <CheckList
          go={go}
          rows={[
            ...(parts.length > 1 ? [{ step: "Part", label: "Part", value: parts[part].title }] : []),
            { step: "Court", label: "Paper", value: PAPER_LABEL[court.paper] },
            { step: "Court", label: "Court", value: linesIn(court.court).join(", ") },
            { step: "Case", label: "Case", value: `${linesIn(court.first).join(", ")} v. ${linesIn(court.second).join(", ")}` },
            { step: "Case", label: "Case number", value: court.caseNumber },
            { step: "Paper", label: "Title", value: court.title },
            { step: "Signer", label: "Signer", value: court.signer },
          ]}
        />
      ),
    },
  ];

  const finish = () => {
    keepSigner(court);
    onFinish(court, part);
  };
  return <Wizard title="Court format" steps={steps} finish="Download Word" finishing="Building..." busy={busy} error={error} onFinish={finish} onClose={onClose} data-testid="court-wizard" />;
}
