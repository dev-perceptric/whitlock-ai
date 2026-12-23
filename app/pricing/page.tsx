import { Archive, Check, Coins, FileText, HardDrive, MessageSquare, Table2, Workflow, type LucideIcon } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { FEATURE_LABEL, PLAN_ORDER, PLANS, TRIAL_DAYS, TRIAL_PLAN } from "@/lib/plans";
import { onApp } from "@/lib/site";

export const metadata = { title: "Pricing · Whitlock" };

const EVERY_PLAN: [LucideIcon, string][] = [
  [MessageSquare, "Threads"],
  [Archive, "Vaults"],
  [Table2, "Review tables"],
  [Workflow, "Workflows"],
  [FileText, "Word add-in"],
];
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
      <div className="every-plan">
        <b>In every plan</b>
        {EVERY_PLAN.map(([Icon, name]) => (
          <span key={name}>
            <Icon size={15} aria-hidden /> {name}
          </span>
        ))}
      </div>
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
              <ul className="small plan-gets">
                <li>
                  <Coins size={14} aria-hidden /> {tokens(p.tokensPerSeat)} AI tokens per person a month
                </li>
                <li>
                  <HardDrive size={14} aria-hidden /> {p.storageGb} GB storage for the firm
                </li>
                {p.features.map((f) => (
                  <li key={f}>
                    <Check size={14} aria-hidden /> {FEATURE_LABEL[f]}
                  </li>
                ))}
              </ul>
              <a className="btn" href={onApp("/signup")}>
                Start free trial
              </a>
            </div>
          );
        })}
      </div>
      <p className="muted small space-top">Prices are in US dollars and exclude tax. Seats follow your member count, prorated each month. Cancel any time.</p>
    </PublicShell>
  );
}
