"use client";

import { useState } from "react";
import { Briefcase, HeartPulse } from "lucide-react";
import { api } from "@/lib/client";
import { readDay, showDay } from "@/lib/typed-day";
import { Choices } from "./Choices";
import { badDate, DEADLINE_HINT, DeadlineField, IncidentFields, InsuranceFields, NO_INJURY } from "./InjuryFields";
import { useAction } from "./Matters";
import { PeoplePicker, TEAM_ROLES, type Person, type Picked } from "./PeoplePicker";
import { Suggest } from "./Suggest";
import { CheckList, Wizard, type WizardStep } from "./Wizard";

type Kind = "general" | "injury";
type Role = "lead" | "member";
const KINDS = [
  { value: "general" as const, label: "General", hint: "A deal, a dispute, advice or anything else.", icon: Briefcase },
  { value: "injury" as const, label: "Personal injury", hint: "Adds a Vault for medical records, a treatment timeline, bill totals and a demand letter.", icon: HeartPulse },
];

/** Set up a matter: what kind it is, who it is for, the case details, and who works on it. */
export function NewMatterWizard({ people, sides }: { people: Person[]; sides: string[] }) {
  const { busy, error, run, router } = useAction();
  const [kind, setKind] = useState<Kind>("general");
  const [d, setD] = useState({ name: "", number: "", client: "", client_side: "" });
  const [injury, setInjury] = useState(NO_INJURY);
  const [team, setTeam] = useState<Picked<Role>[]>([]);
  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement>) => setD({ ...d, [k]: e.target.value });
  const isInjury = kind === "injury";
  // An injury case is for the hurt person unless someone says otherwise.
  const side = d.client_side || (isInjury ? "plaintiff" : "");

  const open = () =>
    void run(async () => {
      const members = team.map((m) => ({ userId: m.user_id, role: m.role }));
      const r = await api<{ id: string }>("/api/matters", { body: { ...d, kind, members, injury: isInjury ? injury : undefined } });
      router.push(`/matters/${r.id}`);
      router.refresh();
    }, false);

  const caseSteps: WizardStep[] = [
    { name: "Incident", title: "What happened?", hint: "Fill in what you know today. You can add the rest later.", check: () => badDate(injury.incident_date, "The date of loss"), body: <IncidentFields value={injury} onChange={setInjury} /> },
    { name: "Insurance", title: "Who is the insurance company?", hint: "The demand letter uses these details, so they save you typing later.", body: <InsuranceFields value={injury} onChange={setInjury} /> },
    { name: "Deadline", title: "When is the last day to file suit?", hint: DEADLINE_HINT, check: () => badDate(injury.sol_date, "The limitations date"), body: <DeadlineField value={injury} onChange={setInjury} /> },
  ];
  const day = (typed: string) => showDay(readDay(typed) ?? "");

  const steps: WizardStep[] = [
    { name: "Type", title: "What kind of matter is it?", hint: "This sets up the right tools from the start.", body: <Choices label="Type" value={kind} onChange={setKind} options={KINDS} /> },
    {
      name: "Basics",
      title: "What should we call it?",
      check: () => (d.name.trim() ? "" : "Please give the matter a name, so you can find it later."),
      body: (
        <>
          <div className="field">
            <label htmlFor="matter-name">Name</label>
            <input id="matter-name" type="text" value={d.name} onChange={set("name")} maxLength={160} placeholder={isInjury ? "e.g. Ortiz v. Vale Transit" : "e.g. Acme / Beta merger"} autoComplete="off" aria-required="true" />
          </div>
          <div className="field">
            <label htmlFor="matter-number">
              Matter number <span className="muted">(optional)</span>
            </label>
            <input id="matter-number" type="text" value={d.number} onChange={set("number")} maxLength={40} placeholder="e.g. 2026-0142" autoComplete="off" />
          </div>
        </>
      ),
    },
    {
      name: "Client",
      title: "Who is the client?",
      hint: "Whitlock reads and drafts from your client's side, so it helps to say which side that is.",
      body: (
        <>
          <div className="field">
            <label htmlFor="matter-client">Client</label>
            <input id="matter-client" type="text" value={d.client} onChange={set("client")} maxLength={160} placeholder={isInjury ? "e.g. Rosa Ortiz" : "e.g. Acme Corp"} autoComplete="off" />
          </div>
          <div className="field">
            <label htmlFor="matter-side">We act for the</label>
            <Suggest id="matter-side" value={d.client_side} onChange={(v) => setD({ ...d, client_side: v })} suggestions={sides} maxLength={100} placeholder={isInjury ? "plaintiff" : "firm's usual side"} />
          </div>
        </>
      ),
    },
    ...(isInjury ? caseSteps : []),
    ...(people.length
      ? [
          {
            name: "Team",
            title: "Who is working on it?",
            hint: "You're the lead. Leads can change the team and close the matter. You can add people later too.",
            body: <PeoplePicker members={team} people={people} roles={TEAM_ROLES} firstRole="member" addLabel="Add to team" roleLabel="Role" onChange={setTeam} />,
          },
        ]
      : []),
    {
      name: "Check",
      title: "Does this look right?",
      hint: "You can change any of this after the matter is open.",
      body: (go) => (
        <CheckList
          go={go}
          rows={[
            { step: "Type", label: "Type", value: KINDS.find((k) => k.value === kind)?.label },
            { step: "Basics", label: "Name", value: d.name },
            { step: "Basics", label: "Matter number", value: d.number },
            { step: "Client", label: "Client", value: d.client },
            { step: "Client", label: "We act for the", value: side || "Firm's usual side" },
            ...(isInjury
              ? [
                  { step: "Incident", label: "Date of loss", value: day(injury.incident_date) },
                  { step: "Insurance", label: "Insurance company", value: injury.insurer },
                  { step: "Deadline", label: "Limitations date", value: day(injury.sol_date) },
                ]
              : []),
            ...(people.length ? [{ step: "Team", label: "Team", value: ["You", ...team.map((m) => m.name)].join(", ") }] : []),
          ]}
        />
      ),
    },
  ];

  return <Wizard title="New matter" steps={steps} finish="Open matter" finishing="Opening..." busy={busy} error={error} onFinish={open} onClose={() => router.push("/matters")} figure="matter" data-testid="new-matter" />;
}
