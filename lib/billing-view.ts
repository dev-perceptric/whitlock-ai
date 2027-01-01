import "server-only";
import { daysText, dollars, getBilling, storageUsed } from "./billing";
import { FEATURE_LABEL, freeUntil, PLAN_ORDER, PLANS, storageBytes } from "./plans";
import { usageSummary } from "./usage";
import type { BillingView, PlanCard } from "@/components/Billing";

const FULL = 100;
const KB = 1024;
const MB = KB * KB;
const GB = MB * KB;
const MILLION = 1_000_000;
const THOUSAND = 1000;

const pct = (used: number, limit: number) => (limit > 0 ? Math.min(FULL, Math.round((used / limit) * FULL)) : 0);
const bytes = (n: number) => (n >= GB ? `${(n / GB).toFixed(1)} GB` : `${Math.round(n / MB)} MB`);
const tokens = (n: number) => (n >= MILLION ? `${(n / MILLION).toFixed(1)}M` : `${Math.round(n / THOUSAND)}k`);

const STATUS_TEXT: Record<string, (daysLeft: number, locked: boolean) => string> = {
  trialing: (d, locked) => (locked ? "Trial ended" : `Free trial, ${daysText(d)} left`),
  active: () => "Active",
  past_due: (_d, locked) => (locked ? "Payment failed, read-only" : "Payment failed"),
  canceled: () => "Canceled",
};

export async function billingView(orgId: string, isOwner: boolean, justPaid: boolean): Promise<BillingView> {
  const [info, usage, stored] = await Promise.all([getBilling(orgId), usageSummary(orgId), storageUsed(orgId)]);
  const limitBytes = storageBytes(info.plan);
  const plans: PlanCard[] = PLAN_ORDER.map((id) => {
    const p = PLANS[id];
    return {
      id,
      name: p.name,
      price: dollars(p.pricePerSeat),
      tokens: tokens(p.tokensPerSeat),
      storage: `${p.storageGb >= KB ? `${p.storageGb / THOUSAND} TB` : `${p.storageGb} GB`}`,
      features: p.features.map((f) => FEATURE_LABEL[f]),
      blurb: p.blurb,
    };
  });
  return {
    enabled: info.enabled,
    planId: info.plan.id,
    planName: `${info.plan.name} plan`,
    status: info.status,
    statusText: STATUS_TEXT[info.status](info.daysLeft, info.locked),
    members: info.members,
    monthly: dollars(info.plan.pricePerSeat * info.members),
    seatPrice: dollars(info.plan.pricePerSeat),
    tokensUsed: tokens(usage.tokens),
    tokensLimit: usage.limit > 0 ? tokens(usage.limit) : "no limit",
    tokensPct: pct(usage.tokens, usage.limit),
    storageUsed: bytes(stored),
    storageLimit: `${info.plan.storageGb} GB`,
    storagePct: pct(stored, limitBytes),
    freeUntil: info.status === "trialing" ? (freeUntil(info.trialEndsAt)?.toISOString() ?? null) : null,
    hasCustomer: info.hasCustomer,
    isOwner,
    plans,
    justPaid,
  };
}
