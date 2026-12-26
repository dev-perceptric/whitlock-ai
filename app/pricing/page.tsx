import type { Metadata } from "next";
import { Drawing } from "@/components/Drawing";
import { Closing } from "@/components/home/Closing";
import { Faq } from "@/components/home/Faq";
import { Plans } from "@/components/home/Plans";
import { PlanTable } from "@/components/home/PlanTable";
import { PublicShell } from "@/components/PublicShell";
import { REFUND_DAYS, SUPPORT_EMAIL } from "@/lib/company";
import { BILLING_FACTS, PLAN_VIEWS } from "@/lib/plan-details";
import { TRIAL_DAYS } from "@/lib/plans";
import { onApp } from "@/lib/site";

export const metadata: Metadata = {
  title: "Pricing · Whitlock",
  description: `Compare Whitlock plans for law firms. Every plan includes chat, Vaults, review tables, workflows and the Word add-in, with a ${TRIAL_DAYS}-day free trial.`,
};

const FAQ = [
  { q: "What is an AI token?", a: "A token is a short piece of text, often part of a word. AI usage counts the text Whitlock reads and the text it writes, so a long document uses more tokens than a short question." },
  { q: "How do we monitor our AI usage?", a: "Settings shows how much of the monthly allowance has been used. Administrators can also view usage by matter, by person and by type of work." },
  { q: "Can we use our own Anthropic account?", a: "Yes. The firm’s owner can add an Anthropic API key in Settings. Anthropic then bills the firm directly, and the plan’s AI allowance does not apply." },
  { q: "Can we change plans later?", a: "Yes. The firm’s owner can change plans in Settings. A plan applies to the entire firm, so members cannot be on different plans." },
  { q: "Can we get a refund?", a: `Partial months are not refunded, except where the law requires it. If you were charged by mistake, write to ${SUPPORT_EMAIL} within ${REFUND_DAYS} days of the charge and we will refund it.` },
  { q: "What happens when our storage is full?", a: "New uploads are paused until you delete files or upgrade. Existing files are not affected." },
  { q: "Are taxes included?", a: "No. Prices are in US dollars and exclude tax." },
  { q: "Can Whitlock be used with real medical records?", a: "Not at present. The required medical privacy agreements are not yet in place, so use sample records only." },
];

export default function PricingPage() {
  return (
    <PublicShell last={<Closing title="Try Whitlock at your firm" />}>
      <header className="s-head">
        <h1>Plans and pricing</h1>
        <p>Every plan includes the full Whitlock workspace. The difference lies in AI usage, storage, sign-in and administration.</p>
      </header>
      <Plans plans={PLAN_VIEWS} signup={onApp("/signup")} />
      <p className="s-small">Every plan begins with a {TRIAL_DAYS}-day free trial, with no credit card required. Prices are in US dollars and exclude tax.</p>
      <section>
        <h2>Compare plans in detail</h2>
        <PlanTable />
      </section>
      <section>
        <h2>How billing works</h2>
        <dl className="s-facts">
          {BILLING_FACTS.map((f) => (
            <div key={f.title}>
              <dt><Drawing figure={f.figure} flush />{f.title}</dt>
              <dd>{f.text}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="f-faq p-faq">
        <h2>Frequently asked questions</h2>
        <div><Faq items={FAQ} open /></div>
      </section>
    </PublicShell>
  );
}
