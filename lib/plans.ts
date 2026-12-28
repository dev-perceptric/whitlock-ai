// The plans in one place. Prices are in US dollars per seat per month.
// Stripe price ids come from the environment, one per plan.

export type PlanId = "starter" | "team" | "firm";

export type Feature = "oidc_sso" | "saml" | "scim" | "require_sso" | "audit_export";

export type Plan = {
  id: PlanId;
  name: string;
  pricePerSeat: number;
  /** AI tokens per seat per month. */
  tokensPerSeat: number;
  /** File storage for the whole firm, in GB. */
  storageGb: number;
  features: Feature[];
  blurb: string;
};

const KB = 1024;
const GB = KB * KB * KB;

const STARTER_PRICE = 39;
const STARTER_TOKENS = 500_000;
const STARTER_GB = 10;
const TEAM_PRICE = 89;
const TEAM_TOKENS = 2_000_000;
const TEAM_GB = 100;
const FIRM_PRICE = 169;
const FIRM_TOKENS = 5_000_000;
const FIRM_GB = 1000;
export const TRIAL_PLAN: PlanId = "team";
export const TRIAL_DAYS = 14;
/** How many people a firm can have during the trial, counting invites not used yet. */
export const TRIAL_PEOPLE = 5;
/** Stripe takes a free period's end only when it is at least 48 hours away. The hour on top is for getting there. */
const MIN_FREE_MS = 49 * 60 * 60 * 1000;

/** When the first payment is due if a firm on its first trial picks a plan now: the trial's end, or 49 hours from now when that is nearer. Null means right away. */
export function freeUntil(trialEndsAt: Date, now = Date.now()): Date | null {
  const end = new Date(trialEndsAt).getTime();
  return end > now ? new Date(Math.max(end, now + MIN_FREE_MS)) : null;
}
/** Days after a failed payment before the firm turns read-only. */
export const GRACE_DAYS = 14;

export const PLANS: Record<PlanId, Plan> = {
  starter: {
    id: "starter",
    name: "Starter",
    pricePerSeat: STARTER_PRICE,
    tokensPerSeat: STARTER_TOKENS,
    storageGb: STARTER_GB,
    features: ["oidc_sso"],
    blurb: "For small teams beginning with Whitlock.",
  },
  team: {
    id: "team",
    name: "Team",
    pricePerSeat: TEAM_PRICE,
    tokensPerSeat: TEAM_TOKENS,
    storageGb: TEAM_GB,
    features: ["oidc_sso", "audit_export"],
    blurb: "For practice groups with greater AI usage and storage needs.",
  },
  firm: {
    id: "firm",
    name: "Firm",
    pricePerSeat: FIRM_PRICE,
    tokensPerSeat: FIRM_TOKENS,
    storageGb: FIRM_GB,
    features: ["oidc_sso", "saml", "scim", "require_sso", "audit_export"],
    blurb: "For firms that require SAML sign-on and centralized user management.",
  },
};

const MILLION = 1_000_000;
/** "500,000" or "2.5 million". */
export const tokenCount = (n: number) => (n >= MILLION ? `${(n / MILLION).toLocaleString("en-US")} million` : n.toLocaleString("en-US"));

export const PLAN_ORDER: PlanId[] = ["starter", "team", "firm"];

export const FEATURE_LABEL: Record<Feature, string> = {
  oidc_sso: "Google and Microsoft sign-in",
  saml: "SAML single sign-on",
  scim: "SCIM user sync",
  require_sso: "Require SSO",
  audit_export: "Audit log export",
};

export function isPlanId(value: unknown): value is PlanId {
  return value === "starter" || value === "team" || value === "firm";
}

export const storageBytes = (plan: Plan) => plan.storageGb * GB;

const PRICE_ENV: Record<PlanId, string> = { starter: "STRIPE_PRICE_STARTER", team: "STRIPE_PRICE_TEAM", firm: "STRIPE_PRICE_FIRM" };

export const stripePrice = (plan: PlanId) => process.env[PRICE_ENV[plan]] ?? "";

/** The plan a Stripe price id belongs to. */
export function planForPrice(priceId: string): PlanId | null {
  return PLAN_ORDER.find((p) => stripePrice(p) && stripePrice(p) === priceId) ?? null;
}
