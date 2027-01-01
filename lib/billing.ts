import "server-only";
import { outbound } from "./outbound";
import crypto from "node:crypto";
import { isUuid, query, withOrg, withTx, type Db } from "./db";
import { audit } from "./audit";
import { BAD_GATEWAY, BAD_REQUEST, HttpError } from "./errors";
import { escapeHtml, sendEmail } from "./email";
import { enqueue } from "./jobs";
import { staffEmails } from "./staff";
import { freeUntil, GRACE_DAYS, isPlanId, PLAN_ORDER, PLANS, planForPrice, storageBytes, stripePrice, TRIAL_DAYS, TRIAL_PEOPLE, TRIAL_PLAN, type Feature, type Plan, type PlanId } from "./plans";

// Billing with Stripe. Without STRIPE_SECRET_KEY billing is off: no trial clock, no limits
// from plans, nothing read-only (for self-hosting and development).

const FIRM_CLOSING = 423;
const PAYMENT_REQUIRED = 402;
const NOT_FOUND = 404;
const CONFLICT = 409;
const DAY_MS = 86_400_000;
const SECOND_MS = 1000;
const SIGNATURE_TOLERANCE_S = 300;
const ERROR_MAX = 300;
const SEAT_SYNC_DELAY_MS = 5000;
/** Each try waits twice as long as the one before, so this many take about a day and a half. */
const RENEWAL_ATTEMPTS = 12;
/** A Stripe message still marked as being handled after this long was cut off by a stopped server. */
const EVENT_CUT_OFF_MINUTES = 5;
const CENTS = 100;
const KB = 1024;
const MB = KB * KB;

export const billingEnabled = () => Boolean(process.env.STRIPE_SECRET_KEY);

// Strips one trailing slash from a URL. Matches the "/" in "https://x.com/"; leaves "https://x.com" alone.
// https://regex101.com/?regex=%5C%2F%24&testString=https%3A%2F%2Fx.com%2F
const trimSlash = (u: string) => u.replace(/\/$/, "");
const stripeApi = () => trimSlash(process.env.STRIPE_API_URL || "https://api.stripe.com");
const appUrl = () => trimSlash(process.env.APP_URL ?? "http://localhost:3000");

type OrgBilling = {
  plan: string;
  billing_status: "trialing" | "active" | "past_due" | "canceled";
  trial_ends_at: Date;
  past_due_since: Date | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  stripe_item_id: string | null;
  seats: number;
  period_end: Date | null;
};

export type Banner = { kind: "info" | "warn" | "error"; text: string };

export type BillingInfo = {
  enabled: boolean;
  plan: Plan;
  status: OrgBilling["billing_status"];
  trialEndsAt: Date;
  daysLeft: number;
  members: number;
  paidSeats: number;
  locked: boolean;
  banner: Banner | null;
  hasCustomer: boolean;
  periodEnd: Date | null;
};

async function orgBilling(orgId: string, db?: Db): Promise<OrgBilling> {
  const read = db ? async (sql: string, args: unknown[]) => (await db.query<OrgBilling>(sql, args)).rows : query<OrgBilling>;
  const rows = await read(
    `SELECT plan, billing_status, trial_ends_at, past_due_since, stripe_customer_id, stripe_subscription_id, stripe_item_id, seats, period_end
       FROM organizations WHERE id = $1`,
    [orgId],
  );
  return rows[0];
}

export async function memberCount(orgId: string): Promise<number> {
  const rows = await query<{ n: number }>("SELECT count(*)::int AS n FROM memberships WHERE org_id = $1", [orgId]);
  return rows[0]?.n ?? 0;
}

export const TRIAL_FULL = `Your free trial covers up to ${TRIAL_PEOPLE} people, counting invites that have not been used yet. To add more, the firm's owner can choose a plan in Settings → Billing.`;
export const TRIAL_FULL_JOINING = `This firm's free trial covers up to ${TRIAL_PEOPLE} people, and it is full. Ask the firm's owner to choose a plan, then try again.`;

/**
 * Whether a firm on the free trial has no place left for one more person. Counts its members and the open invites of
 * other people; someone using an invite already has a place, so `countInvites` is false for them. Call it in the
 * transaction that adds the person: it lets one through at a time, so two cannot both take the last place.
 */
export async function trialFull(db: Db, orgId: string, email: string, countInvites = true): Promise<boolean> {
  if (!billingEnabled()) return false;
  await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`people:${orgId}`]);
  const r = await db.query<{ people: number }>(
    `SELECT ((SELECT count(*) FROM memberships m WHERE m.org_id = o.id)
           + (SELECT count(*) FROM member_invites i
               WHERE $3 AND i.org_id = o.id AND i.expires_at > now() AND i.email <> $2
                 AND NOT EXISTS (SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = o.id AND u.email = i.email)))::int AS people
       FROM organizations o WHERE o.id = $1 AND o.billing_status = 'trialing'`,
    [orgId, email, countInvites],
  );
  return (r.rows[0]?.people ?? 0) >= TRIAL_PEOPLE;
}

const planOf = (id: string) => PLANS[isPlanId(id) ? id : TRIAL_PLAN];
const daysUntil = (d: Date, now: number) => Math.max(0, Math.ceil((new Date(d).getTime() - now) / DAY_MS));

/** "1 day" or "3 days". */
export const daysText = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

type StatusView = { locked: (b: OrgBilling, now: number) => boolean; banner: (b: OrgBilling, now: number) => Banner | null };

const STATUS: Record<OrgBilling["billing_status"], StatusView> = {
  trialing: {
    locked: (b, now) => new Date(b.trial_ends_at).getTime() < now,
    banner: (b, now) => {
      const left = daysUntil(b.trial_ends_at, now);
      if (new Date(b.trial_ends_at).getTime() < now) return { kind: "error", text: "Your free trial has ended. Files stay readable. Choose a plan to keep working." };
      return { kind: "info", text: `Free trial: ${daysText(left)} left.` };
    },
  },
  active: { locked: () => false, banner: () => null },
  past_due: {
    locked: (b, now) => Boolean(b.past_due_since) && new Date(b.past_due_since ?? now).getTime() + GRACE_DAYS * DAY_MS < now,
    banner: (b, now) => {
      const until = new Date(new Date(b.past_due_since ?? now).getTime() + GRACE_DAYS * DAY_MS);
      if (until.getTime() < now) return { kind: "error", text: "Payment failed and the grace period is over. Files stay readable. Update your card to keep working." };
      return { kind: "warn", text: `Your last payment failed. Update your card within ${daysText(daysUntil(until, now))} to keep working.` };
    },
  },
  canceled: {
    locked: () => true,
    banner: () => ({ kind: "error", text: "Your subscription has ended. Files stay readable. Choose a plan to keep working." }),
  },
};

export async function getBilling(orgId: string): Promise<BillingInfo> {
  const b = await orgBilling(orgId);
  const members = await memberCount(orgId);
  const now = Date.now();
  const enabled = billingEnabled();
  const view = STATUS[b.billing_status];
  return {
    enabled,
    plan: planOf(b.plan),
    status: b.billing_status,
    trialEndsAt: b.trial_ends_at,
    daysLeft: daysUntil(b.trial_ends_at, now),
    members,
    paidSeats: b.seats,
    locked: enabled && view.locked(b, now),
    banner: enabled ? view.banner(b, now) : null,
    hasCustomer: Boolean(b.stripe_customer_id),
    periodEnd: b.period_end,
  };
}

/** Refuse new work (asking, running, uploading) when the firm is read-only. Reading still works. */
export async function assertWritable(orgId: string): Promise<void> {
  const closing = (await query<{ delete_after: Date | null }>("SELECT delete_after FROM organizations WHERE id = $1", [orgId]))[0]?.delete_after;
  if (closing) {
    throw new HttpError(FIRM_CLOSING, `This firm is being closed and will be deleted on ${closing.toDateString()}. Files stay readable. The owner can undo this in Settings.`);
  }
  if (!billingEnabled()) return;
  const info = await getBilling(orgId);
  if (info.locked) throw new HttpError(PAYMENT_REQUIRED, `${info.banner?.text ?? "Billing needs attention."} An admin can fix this in Settings → Billing.`);
}

/** Whether the firm's plan has a feature. Everything is on when billing is off. */
export async function hasFeature(orgId: string, feature: Feature): Promise<boolean> {
  if (!billingEnabled()) return true;
  const b = await orgBilling(orgId);
  return planOf(b.plan).features.includes(feature);
}

export async function requireFeature(orgId: string, feature: Feature, label: string): Promise<void> {
  if (await hasFeature(orgId, feature)) return;
  const lowest = PLAN_ORDER.map((id) => PLANS[id]).find((p) => p.features.includes(feature));
  throw new HttpError(PAYMENT_REQUIRED, `${label} is on the ${lowest?.name ?? "Firm"} plan. Upgrade in Settings → Billing.`);
}

/** The month's AI token allowance from the plan, or null when billing is off. */
export async function planTokenLimit(orgId: string): Promise<number | null> {
  if (!billingEnabled()) return null;
  const b = await orgBilling(orgId);
  return planOf(b.plan).tokensPerSeat * Math.max(1, await memberCount(orgId));
}

export async function storageUsed(orgId: string): Promise<number> {
  return withOrg(orgId, async (db) => {
    const r = await db.query<{ n: string }>(
      `SELECT (SELECT coalesce(sum(size_bytes), 0) FROM documents)
            + (SELECT coalesce(sum(size_bytes), 0) FROM document_versions)
            + (SELECT coalesce(sum(size_bytes), 0) FROM space_uploads) AS n`,
    );
    return Number(r.rows[0]?.n ?? 0);
  });
}

/** Refuse an upload that would go over the plan's storage. */
export async function checkStorage(orgId: string, addBytes: number): Promise<void> {
  if (!billingEnabled()) return;
  const plan = planOf((await orgBilling(orgId)).plan);
  const used = await storageUsed(orgId);
  if (used + addBytes > storageBytes(plan)) {
    throw new HttpError(
      PAYMENT_REQUIRED,
      `Your firm has used its ${plan.storageGb} GB of storage (${Math.round(used / MB)} MB). Delete old files or upgrade in Settings → Billing.`,
    );
  }
}

/** The storage message for an upload that does not fit, or "" when it fits. */
export async function storageProblem(orgId: string, addBytes: number): Promise<string> {
  try {
    await checkStorage(orgId, addBytes);
    return "";
  } catch (err) {
    if (err instanceof HttpError) return err.message;
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Stripe
// ---------------------------------------------------------------------------

/** The version of Stripe's API this code was written for, so a change in the Stripe account's own version breaks nothing. */
const STRIPE_VERSION = "2026-12-16.endive";
const PAGE = "limit=100";

export class StripeError extends HttpError {
  constructor(message: string, readonly answer: number) {
    super(BAD_GATEWAY, message);
  }
}

async function stripe<T>(path: string, form: Record<string, string> = {}, method = "POST"): Promise<T> {
  const res = await outbound(`${stripeApi()}${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY ?? ""}`, "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": STRIPE_VERSION },
    body: method === "GET" ? undefined : new URLSearchParams(form),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new StripeError(`Stripe: ${(data.error?.message ?? res.statusText).slice(0, ERROR_MAX)}`, res.status);
  return data;
}

function requireStripe(): void {
  if (!billingEnabled()) throw new HttpError(BAD_REQUEST, "Billing is not set up on this server.");
}

/** One billing change at a time for a firm. What was saved before an error stays saved. Use only `db` inside: a second connection could wait forever. */
async function oneAtATime<T>(orgId: string, fn: (db: Db) => Promise<T>): Promise<T> {
  const done = await withTx(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`billing:${orgId}`]);
    try {
      return { value: await fn(db) };
    } catch (error) {
      return { error };
    }
  });
  if ("error" in done) throw done.error;
  return done.value;
}

/** The firm's Stripe customer, made the first time or when Stripe no longer has it. */
async function firmCustomer(db: Db, orgId: string, saved: string | null, email: string): Promise<string> {
  if (saved) {
    const found = await stripe<{ deleted?: boolean }>(`/v1/customers/${saved}`, {}, "GET").catch((err) => {
      if (err instanceof StripeError && err.answer === NOT_FOUND) return { deleted: true };
      throw err;
    });
    if (!found.deleted) return saved;
  }
  const firm = await db.query<{ name: string }>("SELECT name FROM organizations WHERE id = $1", [orgId]);
  const made = await stripe<{ id: string }>("/v1/customers", { email, name: firm.rows[0]?.name ?? "", "metadata[org_id]": orgId });
  await db.query("UPDATE organizations SET stripe_customer_id = $2 WHERE id = $1", [orgId, made.id]);
  return made.id;
}

/** Close checkout pages left open in other tabs, so a firm cannot pay twice. */
async function closeOpenCheckouts(customer: string): Promise<void> {
  const open = await stripe<{ data: { id: string }[] }>(`/v1/checkout/sessions?customer=${customer}&status=open&${PAGE}`, {}, "GET");
  try {
    await Promise.all(open.data.map((s) => stripe(`/v1/checkout/sessions/${s.id}/expire`)));
  } catch (err) {
    console.error("Could not close a checkout page", err);
    throw new HttpError(CONFLICT, "A payment for this firm may already be in progress. Wait a minute, refresh this page and try again.");
  }
}

/** Stripe Tax works only after a head office address and tax registrations are set in Stripe, so it has its own switch. */
const taxOn = () => process.env.STRIPE_TAX === "on";

/** Days left in the free trial stay free, for the firm's first subscription only. One whose first payment never went through does not count. */
function freeDays(b: OrgBilling, subs: Subscription[]): Record<string, string> {
  const first = b.billing_status === "trialing" && !b.stripe_subscription_id && subs.every((s) => s.status.startsWith("incomplete"));
  const free = first ? freeUntil(b.trial_ends_at) : null;
  return free ? { "subscription_data[trial_end]": String(Math.floor(free.getTime() / SECOND_MS)) } : {};
}

/** A Stripe Checkout page for a plan, with one seat per member. */
export async function startCheckout(orgId: string, user: { id: string; email: string }, planId: PlanId): Promise<string> {
  requireStripe();
  const price = stripePrice(planId);
  if (!price) throw new HttpError(BAD_REQUEST, `No Stripe price is set for the ${PLANS[planId].name} plan.`);
  const members = Math.max(1, await memberCount(orgId));
  const url = await oneAtATime(orgId, async (db) => {
    const firm = await orgBilling(orgId, db);
    const customer = await firmCustomer(db, orgId, firm.stripe_customer_id, user.email);
    // Ask Stripe, not our own row: a payment made a moment ago may not have reached us yet.
    const subs = await stripe<{ data: Subscription[] }>(`/v1/subscriptions?customer=${customer}&status=all&${PAGE}`, {}, "GET");
    const live = subs.data.find((s) => SUB_STATUS[s.status] && SUB_STATUS[s.status] !== "canceled");
    if (live) {
      await saveSubscription(db, orgId, live);
      return null;
    }
    await closeOpenCheckouts(customer);
    const session = await stripe<{ url: string }>("/v1/checkout/sessions", {
      mode: "subscription",
      customer,
      "line_items[0][price]": price,
      "line_items[0][quantity]": String(members),
      client_reference_id: orgId,
      "subscription_data[metadata][org_id]": orgId,
      ...freeDays(firm, subs.data),
      "metadata[org_id]": orgId,
      allow_promotion_codes: "true",
      "tax_id_collection[enabled]": "true",
      "customer_update[name]": "auto",
      "customer_update[address]": "auto",
      ...(taxOn() ? { "automatic_tax[enabled]": "true" } : {}),
      success_url: `${appUrl()}/settings?billing=done#billing`,
      cancel_url: `${appUrl()}/settings#billing`,
    });
    return session.url;
  });
  if (!url) throw new HttpError(BAD_REQUEST, "The firm already has a subscription. Change plans in Manage billing.");
  await withOrg(orgId, (db) => audit(db, orgId, user.id, "billing.checkout_started", PLANS[planId].name));
  return url;
}

/** Stripe's customer portal: cards, invoices, tax ids, plan changes. */
export async function portalUrl(orgId: string): Promise<string> {
  requireStripe();
  const b = await orgBilling(orgId);
  if (!b.stripe_customer_id) throw new HttpError(BAD_REQUEST, "There is no billing account yet. Choose a plan first.");
  const s = await stripe<{ url: string }>("/v1/billing_portal/sessions", { customer: b.stripe_customer_id, return_url: `${appUrl()}/settings#billing` });
  return s.url;
}

/** Check the Stripe-Signature header (HMAC-SHA256 of "timestamp.body"). */
export function verifyStripeSignature(body: string, header: string, secret: string, now = Date.now()): boolean {
  const parts = header.split(",").map((p) => p.split("="));
  const t = parts.find(([k]) => k === "t")?.[1] ?? "";
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v ?? "");
  if (!t || !sigs.length || Math.abs(now / SECOND_MS - Number(t)) > SIGNATURE_TOLERANCE_S) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return sigs.some((s) => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}

type Subscription = {
  id: string;
  customer: string;
  status: string;
  metadata?: { org_id?: string };
  current_period_end?: number;
  items?: { data?: { id: string; quantity?: number; price?: { id?: string }; current_period_end?: number }[] };
};
/** The parts of the objects in Stripe's messages that we read. */
type StripeObject = {
  id?: string;
  customer?: unknown;
  metadata?: { org_id?: string };
  client_reference_id?: unknown;
  subscription?: string;
  parent?: { subscription_details?: { subscription?: string } };
  charge?: unknown;
  payment_intent?: unknown;
};
type StripeEvent = { id: string; type: string; data: { object: StripeObject } };

const SUB_STATUS: Record<string, OrgBilling["billing_status"]> = {
  active: "active",
  trialing: "active",
  past_due: "past_due",
  unpaid: "past_due",
  canceled: "canceled",
  incomplete_expired: "canceled",
};

/** The firm a Stripe object belongs to: by its customer, or by the firm id we put on it when the customer is new to us. */
async function orgForStripe(obj: StripeObject): Promise<string | null> {
  const known = await query<{ id: string }>("SELECT id FROM organizations WHERE stripe_customer_id = $1", [String(obj.customer ?? "")]);
  if (known.length) return known[0].id;
  const tagged = obj.metadata?.org_id ?? obj.client_reference_id;
  if (!isUuid(tagged)) return null;
  return (await query<{ id: string }>("SELECT id FROM organizations WHERE id = $1", [tagged]))[0]?.id ?? null;
}

/** Save what Stripe says about a subscription. Returns the plan and status when something changed. */
async function saveSubscription(db: Db, orgId: string, sub: Subscription): Promise<{ text: string; seats: number } | null> {
  const status = SUB_STATUS[sub.status];
  const before = await orgBilling(orgId, db);
  if (!status || !before) return null;
  // An old subscription that fails or ends says nothing about the one the firm pays for now.
  if (before.stripe_subscription_id && before.stripe_subscription_id !== sub.id && status !== "active") return null;
  const item = sub.items?.data?.[0];
  const seats = item?.quantity ?? 0;
  const plan = planForPrice(item?.price?.id ?? "");
  if (!plan) console.error(`Stripe price ${item?.price?.id} belongs to no plan. The firm keeps its ${before.plan} plan. Check STRIPE_PRICE_*.`, { orgId });
  const periodEnd = sub.current_period_end ?? item?.current_period_end;
  await db.query(
    `UPDATE organizations SET billing_status = $2, plan = coalesce($3, plan), stripe_customer_id = $4, stripe_subscription_id = $5,
       stripe_item_id = $6, seats = $7, period_end = $8,
       past_due_since = CASE WHEN $2 = 'past_due' THEN coalesce(past_due_since, now()) ELSE NULL END
     WHERE id = $1`,
    [orgId, status, plan, sub.customer, sub.id, item?.id ?? null, seats, periodEnd ? new Date(periodEnd * SECOND_MS) : null],
  );
  const same = before.billing_status === status && before.seats === seats && (!plan || before.plan === plan) && before.stripe_subscription_id === sub.id;
  return same ? null : { text: `${plan ?? before.plan} ${status}`, seats };
}

/** Bring a firm up to date with a subscription. Stripe can send messages late or out of order, so this always asks for its current state. */
async function syncSubscription(orgId: string, subId: string): Promise<void> {
  const change = await oneAtATime(orgId, async (db) => saveSubscription(db, orgId, await stripe<Subscription>(`/v1/subscriptions/${subId}`, {}, "GET")));
  if (change) await withOrg(orgId, (db) => audit(db, orgId, null, "billing.subscription_changed", change.text, { seats: change.seats }));
}

async function subscriptionEvent(obj: StripeObject): Promise<void> {
  const orgId = await orgForStripe(obj);
  if (orgId) await syncSubscription(orgId, String(obj.id));
}

/** The subscription an invoice is for. Null for an invoice sent by hand. */
const invoiceSubscription = (obj: StripeObject) => obj.parent?.subscription_details?.subscription ?? obj.subscription ?? null;

/** Tell the Whitlock team about money taken back or at risk. A person decides what to do; the firm is not locked. */
async function tellStaff(what: string, charge: StripeObject, orgId: string | null): Promise<void> {
  const firm = orgId ? (await query<{ name: string }>("SELECT name FROM organizations WHERE id = $1", [orgId]))[0]?.name : null;
  const text = `${what} for ${firm ?? `Stripe customer ${String(charge.customer ?? "unknown")}`}.\n\nSee it in Stripe: https://dashboard.stripe.com/payments/${String(charge.payment_intent ?? charge.id)}`;
  console.warn(text);
  await Promise.all(staffEmails().map((to) => sendEmail({ to, subject: `${what}: ${firm ?? "unknown firm"}`, text, html: `<p>${escapeHtml(text).replaceAll("\n\n", "</p><p>")}</p>` })));
}

/** A dispute or fraud warning names a charge; the charge names the customer. */
const chargeEvent = (what: string, action: string | null) => async (obj: StripeObject): Promise<void> => {
  const charge = typeof obj.charge === "string" ? await stripe<StripeObject>(`/v1/charges/${obj.charge}`, {}, "GET") : obj;
  const orgId = await orgForStripe(charge);
  if (orgId && action) await withOrg(orgId, (db) => audit(db, orgId, null, action));
  await tellStaff(what, charge, orgId);
};

const HANDLERS: Record<string, (obj: StripeObject) => Promise<void>> = {
  "checkout.session.completed": async (obj) => {
    const orgId = await orgForStripe(obj);
    if (!orgId || typeof obj.subscription !== "string") return;
    await syncSubscription(orgId, obj.subscription);
    // Someone may have joined while the payment page was open.
    await queueSeatSync(orgId);
  },
  "customer.subscription.created": subscriptionEvent,
  "customer.subscription.updated": subscriptionEvent,
  "customer.subscription.deleted": subscriptionEvent,
  "invoice.payment_failed": async (obj) => {
    const orgId = await orgForStripe(obj);
    const subId = invoiceSubscription(obj);
    if (!orgId || !subId) return;
    await syncSubscription(orgId, subId);
    await withOrg(orgId, (db) => audit(db, orgId, null, "billing.payment_failed"));
  },
  "invoice.paid": async (obj) => {
    const orgId = await orgForStripe(obj);
    const subId = invoiceSubscription(obj);
    if (orgId && subId) await syncSubscription(orgId, subId);
  },
  "charge.refunded": chargeEvent("Payment refunded", "billing.refunded"),
  "charge.dispute.created": chargeEvent("Payment disputed", "billing.disputed"),
  // Not in the firm's audit log: it is a warning for us, and nothing is proven yet.
  "radar.early_fraud_warning.created": chargeEvent("Possible card fraud", null),
};

/**
 * Handle one webhook. Each event id is handled once. Returns false for a bad signature.
 * An event is marked done only after its work is done. One that a stopped server left half way is
 * taken up again when Stripe sends it again, and until then Stripe is told to send it again.
 */
export async function handleWebhook(body: string, signature: string): Promise<boolean> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
  if (!secret || !verifyStripeSignature(body, signature, secret)) return false;
  const event = JSON.parse(body) as StripeEvent;
  const handler = HANDLERS[event.type];
  if (!handler) return true;
  const fresh = await query(
    `INSERT INTO stripe_events (id, type) VALUES ($1, $2)
     ON CONFLICT (id) DO UPDATE SET created_at = now()
       WHERE stripe_events.done_at IS NULL AND stripe_events.created_at < now() - make_interval(mins => $3) RETURNING 1`,
    [event.id, event.type, EVENT_CUT_OFF_MINUTES],
  );
  if (!fresh.length) {
    const done = await query("SELECT 1 FROM stripe_events WHERE id = $1 AND done_at IS NOT NULL", [event.id]);
    if (!done.length) throw new Error(`Stripe event ${event.id} is still being handled.`);
    return true;
  }
  try {
    await handler(event.data.object);
    await query("UPDATE stripe_events SET done_at = now() WHERE id = $1", [event.id]);
  } catch (err) {
    await query("DELETE FROM stripe_events WHERE id = $1", [event.id]);
    throw err;
  }
  return true;
}

/** Ask for the seat count to follow the member count, a few seconds after the last change. */
export async function queueSeatSync(orgId: string): Promise<void> {
  if (!billingEnabled()) return;
  await enqueue("billing-seats", orgId, {}, { delayMs: SEAT_SYNC_DELAY_MS, uniqueKey: `seats:${orgId}` });
}

/** Set the subscription's quantity to the member count, with proration. Looks again after, in case someone joined meanwhile. */
export async function syncSeats(orgId: string): Promise<void> {
  const b = await orgBilling(orgId);
  if (!billingEnabled() || !b.stripe_item_id || b.billing_status === "canceled") return;
  const members = Math.max(1, await memberCount(orgId));
  if (members === b.seats) return;
  await stripe(`/v1/subscription_items/${b.stripe_item_id}`, { quantity: String(members), proration_behavior: "create_prorations" });
  await query("UPDATE organizations SET seats = $2 WHERE id = $1", [orgId, members]);
  await withOrg(orgId, (db) => audit(db, orgId, null, "billing.seats_changed", `${b.seats} → ${members} seats`));
  await syncSeats(orgId);
}

/** "$89" from a whole-dollar price. */
export const dollars = (n: number) => `$${(Math.round(n * CENTS) / CENTS).toLocaleString("en-US")}`;

/** When a firm asks to close: stop renewing at the end of the period (or renew again when the close is undone). */
export async function setRenewal(orgId: string, renew: boolean): Promise<void> {
  if (!billingEnabled()) return;
  const b = await orgBilling(orgId);
  if (!b.stripe_subscription_id || b.billing_status === "canceled") return;
  await stripe(`/v1/subscriptions/${b.stripe_subscription_id}`, { cancel_at_period_end: renew ? "false" : "true" });
}

/** Ask for Stripe to be told, in the background, whether the firm's plan still renews. */
export async function queueRenewal(orgId: string): Promise<void> {
  await enqueue("billing-renewal", orgId, {}, { delayMs: SEAT_SYNC_DELAY_MS, uniqueKey: `renewal:${orgId}`, maxAttempts: RENEWAL_ATTEMPTS });
}

/**
 * Make the plan's renewal match the firm: a closing firm stops renewing, any other renews.
 * Safe to run again. Does nothing once Stripe knows. Throws when Stripe can't be reached, and the firm then stays marked.
 */
export async function syncRenewal(orgId: string): Promise<void> {
  const org = (await query<{ closing: boolean; renewal_pending: boolean }>("SELECT delete_after IS NOT NULL AS closing, renewal_pending FROM organizations WHERE id = $1", [orgId]))[0];
  if (!org?.renewal_pending) return;
  await setRenewal(orgId, !org.closing);
  // Only when the owner has not changed their mind meanwhile. Otherwise the new answer goes to Stripe too.
  const same = await query("UPDATE organizations SET renewal_pending = false WHERE id = $1 AND (delete_after IS NOT NULL) = $2 RETURNING 1", [orgId, org.closing]);
  if (!same.length) await syncRenewal(orgId);
}

/** When a firm is deleted for good: end the subscription now. */
export async function cancelNow(orgId: string): Promise<void> {
  if (!billingEnabled()) return;
  const b = await orgBilling(orgId);
  if (!b.stripe_subscription_id || b.billing_status === "canceled") return;
  await stripe(`/v1/subscriptions/${b.stripe_subscription_id}`, {}, "DELETE").catch((err) => {
    // Already gone at Stripe, so there is nothing left to charge.
    if (!(err instanceof StripeError && err.answer === NOT_FOUND)) throw err;
  });
}

/** The first time billing is on: firms still on a trial get a full one from today, so nobody is locked out without warning. */
export async function openBilling(): Promise<void> {
  if (!billingEnabled()) return;
  await withTx(async (db) => {
    const first = await db.query("INSERT INTO billing_start DEFAULT VALUES ON CONFLICT DO NOTHING RETURNING 1");
    if (!first.rowCount) return;
    await db.query("UPDATE organizations SET trial_ends_at = greatest(trial_ends_at, now() + make_interval(days => $1)) WHERE billing_status = 'trialing'", [TRIAL_DAYS]);
  });
}
