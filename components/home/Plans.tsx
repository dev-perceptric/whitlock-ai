"use client";

import { Minus, Plus } from "lucide-react";
import { type CSSProperties, useId, useState } from "react";
import { Drawing } from "@/components/Drawing";
import type { PlanView } from "@/lib/plan-details";
import { tokenCount } from "@/lib/plans";
import "./plans.css";

const START = 5;
const MOST = 999;
const SLIDER_MOST = 50;

const count = (n: number) => n.toLocaleString("en-US");

/** The plans side by side, priced for the size of firm the visitor picks. */
export function Plans({ plans, signup, heading: Heading = "h2" }: { plans: PlanView[]; signup: string; heading?: "h2" | "h3" }) {
  const id = useId();
  const [typed, setTyped] = useState(String(START));
  const people = Math.min(MOST, Math.max(1, Math.round(Number(typed)) || 1));
  const who = people === 1 ? "1 person" : `${count(people)} people`;
  const slid = Math.min(SLIDER_MOST, people);
  const set = (n: number) => setTyped(String(Math.min(MOST, Math.max(1, n))));

  return (
    <>
      <div className="q-size">
        <label htmlFor={id}>People at your firm</label>
        <input type="range" min={1} max={SLIDER_MOST} value={slid} style={{ "--at": `${((slid - 1) / (SLIDER_MOST - 1)) * 100}%` } as CSSProperties} onChange={(e) => setTyped(e.target.value)} aria-label="People at your firm, slider" />
        <div>
          <button type="button" aria-label="One person fewer" disabled={people <= 1} onClick={() => set(people - 1)}><Minus size={18} aria-hidden /></button>
          <input id={id} type="number" inputMode="numeric" min={1} max={MOST} value={typed} onChange={(e) => setTyped(e.target.value)} onBlur={() => set(people)} />
          <button type="button" aria-label="One person more" disabled={people >= MOST} onClick={() => set(people + 1)}><Plus size={18} aria-hidden /></button>
        </div>
      </div>
      <ul className="q-plans" data-testid="pricing">
        {plans.map((p) => (
          <li key={p.id} data-trial={p.trial || undefined}>
            <Drawing figure={p.figure} flush />
            <div className="q-name">
              <Heading>{p.name}</Heading>
              {p.trial && <em>Free trial plan</em>}
            </div>
            <p>{p.blurb}</p>
            <strong>${p.price}<span>per person, per month</span></strong>
            <p className="q-total"><b>${count(p.price * people)}</b> per month for {who}</p>
            <a className={p.trial ? "h-btn" : "h-btn plain"} href={signup}>Start free trial</a>
            <dl>
              {p.specs.map((s, i) => (
                <div key={s.label}>
                  <dt>{s.label}</dt>
                  <dd>
                    <b>{s.value}</b>
                    {s.share !== undefined && <i aria-hidden="true"><u style={{ width: `${s.share * 100}%` }} /></i>}
                    <span>{s.note}</span>
                    {i === 0 && <span>{who} {people === 1 ? "has" : "share"} {tokenCount(p.tokens * people)}.</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
