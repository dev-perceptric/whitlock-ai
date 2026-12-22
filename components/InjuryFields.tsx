"use client";

import { DateField } from "./DateField";
import { readDay } from "@/lib/typed-day";

/** The case details people type, as text. The server checks them again. */
export type InjuryText = { incident: string; incident_date: string; state: string; insurer: string; claim_number: string; policy_limit: string; sol_date: string };
export const NO_INJURY: InjuryText = { incident: "", incident_date: "", state: "", insurer: "", claim_number: "", policy_limit: "", sol_date: "" };

type Props = { value: InjuryText; onChange: (value: InjuryText) => void };

/** A date is fine when it is left blank. */
export const badDate = (typed: string, name: string) => (typed && !readDay(typed) ? `${name} isn't a date yet. Try one like 3/14/2026.` : "");

export function IncidentFields({ value, onChange }: Props) {
  const set = (k: keyof InjuryText) => (v: string) => onChange({ ...value, [k]: v });
  return (
    <>
      <div className="field">
        <label htmlFor="injury-incident">Describe it in a sentence or two</label>
        <textarea id="injury-incident" rows={3} maxLength={2000} value={value.incident} onChange={(e) => set("incident")(e.target.value)} placeholder="e.g. Rear-ended at a red light on Route 9" />
      </div>
      <div className="pair">
        <div className="field">
          <label htmlFor="injury-date">Date of loss</label>
          <DateField id="injury-date" value={value.incident_date} onChange={set("incident_date")} />
        </div>
        <div className="field">
          <label htmlFor="injury-state">State</label>
          <input id="injury-state" type="text" maxLength={60} value={value.state} onChange={(e) => set("state")(e.target.value)} placeholder="e.g. Oregon" autoComplete="off" />
        </div>
      </div>
    </>
  );
}

export function InsuranceFields({ value, onChange }: Props) {
  const set = (k: keyof InjuryText) => (v: string) => onChange({ ...value, [k]: v });
  return (
    <>
      <div className="field">
        <label htmlFor="injury-insurer">Insurance company</label>
        <input id="injury-insurer" type="text" maxLength={200} value={value.insurer} onChange={(e) => set("insurer")(e.target.value)} autoComplete="off" />
      </div>
      <div className="pair">
        <div className="field">
          <label htmlFor="injury-claim">Claim number</label>
          <input id="injury-claim" type="text" maxLength={100} value={value.claim_number} onChange={(e) => set("claim_number")(e.target.value)} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="injury-limit">Policy limit</label>
          <input id="injury-limit" type="text" maxLength={30} value={value.policy_limit} onChange={(e) => set("policy_limit")(e.target.value)} placeholder="e.g. $100,000" autoComplete="off" />
        </div>
      </div>
    </>
  );
}

export const DEADLINE_HINT = "The limitations date is the last day to file suit. The rules differ by state and claim type, so please enter it yourself and give it a second check.";

export function DeadlineField({ value, onChange }: Props) {
  return (
    <div className="field">
      <label htmlFor="injury-sol">Limitations date</label>
      <DateField id="injury-sol" value={value.sol_date} onChange={(sol_date) => onChange({ ...value, sol_date })} />
    </div>
  );
}
