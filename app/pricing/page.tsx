import Link from "next/link";
import { PublicShell } from "@/components/PublicShell";
import { FEATURE_LABEL, PLAN_ORDER, PLANS, TRIAL_DAYS, TRIAL_PLAN } from "@/lib/plans";

export const metadata = { title: "Pricing · Whitlock" };

const MILLION = 1_000_000;
const THOUSAND = 1000;

const tokens = (n: number) => (n >= MILLION ? `${n / MILLION}M` : `${n / THOUSAND}k`);

export default function PricingPage() {
  return (
    <PublicShell>
      <h1 className="public-title">Simple pricing, per person</h1>
      <p className="lede">
        Every firm starts with {TRIAL_DAYS} days of the {PLANS[TRIAL_PLAN].name} plan for free. No card needed. When the trial ends your files stay readable and downloadable.
      </p>
      <div className="plans" data-testid="pricing">
        {PLAN_ORDER.map((id) => {
          const p = PLANS[id];
          return (
            <div key={id} className={id === TRIAL_PLAN ? "plan-card current" : "plan-card"}>
              <div className="plan-name">{p.name}</div>
              <div className="plan-price">
                ${p.pricePerSeat} <span className="muted small">per person / month</span>
              </div>
              <p className="small muted">{p.blurb}</p>
              <ul className="small">
                <li>Threads, Vaults, review tables, workflows and the Word add-in</li>
                <li>{tokens(p.tokensPerSeat)} AI tokens per person a month</li>
                <li>{p.storageGb} GB storage for the firm</li>
                {p.features.map((f) => (
                  <li key={f}>{FEATURE_LABEL[f]}</li>
                ))}
              </ul>
              <Link className="btn" href="/signup">
                Start free trial
              </Link>
            </div>
          );
        })}
      </div>
      <p className="muted small space-top">Prices are in US dollars and exclude tax. Seats follow your member count, prorated each month. Cancel any time.</p>
    </PublicShell>
  );
}
