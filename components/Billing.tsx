"use client";

import { useState, useSyncExternalStore } from "react";
import { api } from "@/lib/client";

export type PlanCard = { id: string; name: string; price: string; tokens: string; storage: string; features: string[]; blurb: string };

export type BillingView = {
  enabled: boolean;
  planId: string;
  planName: string;
  status: string;
  statusText: string;
  members: number;
  monthly: string;
  seatPrice: string;
  tokensUsed: string;
  tokensLimit: string;
  tokensPct: number;
  storageUsed: string;
  storageLimit: string;
  storagePct: number;
  /** When the first payment is due if a plan is chosen now. Null: right away. */
  freeUntil: string | null;
  hasCustomer: boolean;
  isOwner: boolean;
  plans: PlanCard[];
  justPaid: boolean;
};

const NEAR = 80;

function Meter({ label, used, limit, pct, testId }: { label: string; used: string; limit: string; pct: number; testId: string }) {
  return (
    <div className="meter-row" data-testid={testId}>
      <div className="meter-head">
        <span>{label}</span>
        <span className="muted small">
          {used} of {limit}
        </span>
      </div>
      <div className="meter">
        <div className={pct >= NEAR ? "meter-fill near" : "meter-fill"} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

const never = () => () => {};
const longDate = (iso: string, timeZone?: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone });

/** The day the first payment is due, in the reader's own time zone once the page runs in their browser. */
function FreeUntil({ iso }: { iso: string }) {
  const day = useSyncExternalStore(never, () => longDate(iso), () => longDate(iso, "UTC"));
  return <p className="space-top" data-testid="free-until">You won&apos;t be charged until {day}.</p>;
}

/** Plan, use, upgrade and manage billing. */
export function Billing({ view }: { view: BillingView }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  async function go(url: string, body: unknown, key: string) {
    setError("");
    setBusy(key);
    try {
      window.location.href = (await api<{ url: string }>(url, { body })).url;
    } catch (err) {
      setError((err as Error).message);
      setBusy("");
    }
  }

  if (!view.enabled) return <p className="muted">Billing is off on this server. There are no plan limits.</p>;
  const nearLimit = view.tokensPct >= NEAR || view.storagePct >= NEAR;
  return (
    <div data-testid="billing">
      {error && <div className="alert error">{error}</div>}
      {view.justPaid && <div className="alert success">Thanks. Your plan turns on as soon as Stripe confirms the payment.</div>}
      <p>
        <b data-testid="billing-plan">{view.planName}</b> · <span data-testid="billing-status">{view.statusText}</span>
      </p>
      <p className="muted small">
        {view.members} {view.members === 1 ? "member" : "members"} × {view.seatPrice} = {view.monthly} a month. Each new member adds {view.seatPrice} a month, prorated.
      </p>
      <Meter label="AI this month" used={view.tokensUsed} limit={view.tokensLimit} pct={view.tokensPct} testId="meter-ai" />
      <Meter label="File storage" used={view.storageUsed} limit={view.storageLimit} pct={view.storagePct} testId="meter-storage" />
      {nearLimit && <div className="alert warn">You are close to a limit. A bigger plan raises it.</div>}
      {view.isOwner && view.hasCustomer && (
        <button className="btn secondary space-top" onClick={() => go("/api/billing/portal", {}, "portal")} disabled={busy !== ""} data-testid="manage-billing">
          {busy === "portal" ? "Opening..." : "Manage billing"}
        </button>
      )}
      {view.isOwner && view.freeUntil && <FreeUntil iso={view.freeUntil} />}
      {view.status !== "active" && (
        <div className="plans space-top">
          {view.plans.map((p) => (
            <div key={p.id} className={p.id === view.planId ? "plan-card current" : "plan-card"} data-testid={`plan-${p.id}`}>
              <div className="plan-name">{p.name}</div>
              <div className="plan-price">
                {p.price} <span className="muted small">per person / month</span>
              </div>
              <p className="small muted">{p.blurb}</p>
              <ul className="small">
                <li>{p.tokens} AI tokens per person a month</li>
                <li>{p.storage} storage</li>
                {p.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {view.isOwner ? (
                <button className="btn" onClick={() => go("/api/billing/checkout", { plan: p.id }, p.id)} disabled={busy !== ""}>
                  {busy === p.id ? "Opening..." : `Choose ${p.name}`}
                </button>
              ) : (
                <p className="hint">The firm's owner can choose a plan.</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
