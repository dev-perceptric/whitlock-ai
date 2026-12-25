import { Check } from "lucide-react";
import type { Metadata } from "next";
import { Drawing } from "@/components/Drawing";
import { Closing } from "@/components/home/Closing";
import { Faq } from "@/components/home/Faq";
import { PublicShell } from "@/components/PublicShell";
import type { FigureName } from "@/lib/hairline/figures";
import { FEATURE_LABEL, PLAN_ORDER, PLANS, TRIAL_DAYS, TRIAL_PLAN, type PlanId } from "@/lib/plans";
import { onApp } from "@/lib/site";

export const metadata: Metadata = {
  title: "Pricing · Whitlock",
  description: `Compare Whitlock plans for law firms. Every plan includes chat, Vaults, review tables, workflows and the Word add-in, with a ${TRIAL_DAYS}-day free trial.`,
};

const FIGURE: Record<PlanId, FigureName> = { starter: "folder", team: "binder", firm: "people" };

const MILLION = 1_000_000;
const THOUSAND = 1000;

const tokens = (n: number) => (n >= MILLION ? `${n / MILLION}M` : `${n / THOUSAND}k`);

const FAQ = [
  { q: "What does the free trial include?", a: `The trial provides ${TRIAL_DAYS} days of the ${PLANS[TRIAL_PLAN].name} plan. No credit card is required.` },
  { q: "What happens when the trial ends?", a: "Your files remain available to read and download. You can choose a plan at any time to continue working." },
  { q: "How are seats billed?", a: "Seats follow the number of members in your firm and are prorated each month. You can cancel at any time." },
];

export default function PricingPage() {
  return (
    <PublicShell last={<Closing title="See Whitlock in action" />}>
      <header className="s-head">
        <h1>Plans for firms of every size</h1>
        <p>Every plan includes the full Whitlock workspace. Plans differ in AI usage, storage and sign-in options.</p>
      </header>
      <ul className="s-plans" data-testid="pricing">
        {PLAN_ORDER.map((id) => {
          const p = PLANS[id];
          return (
            <li key={id}>
              <Drawing figure={FIGURE[id]} flush />
              <h2>{p.name}</h2>
              <p>{p.blurb}</p>
              <strong>${p.pricePerSeat}<span>per person, per month</span></strong>
              <ul>
                <li><Check size={18} aria-hidden /> {tokens(p.tokensPerSeat)} AI tokens per person each month</li>
                <li><Check size={18} aria-hidden /> {p.storageGb.toLocaleString("en-US")} GB of storage for the firm</li>
                {p.features.map((f) => <li key={f}><Check size={18} aria-hidden /> {FEATURE_LABEL[f]}</li>)}
              </ul>
              <a className={id === TRIAL_PLAN ? "h-btn" : "h-btn plain"} href={onApp("/signup")}>Start free trial</a>
            </li>
          );
        })}
      </ul>
      <p className="s-small">Every plan includes chat with cited sources, Vaults, review tables, workflows and the Word add-in. Prices are in US dollars and exclude tax.</p>
      <section className="f-faq p-faq">
        <h2>Frequently asked questions</h2>
        <div><Faq items={FAQ} /></div>
      </section>
    </PublicShell>
  );
}
