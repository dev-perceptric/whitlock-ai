// Billing: trial and read-only rules, Stripe webhooks, plan limits and seat sync (with a fake Stripe).
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import crypto, { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const PAYMENT_REQUIRED = 402;
const SECOND_MS = 1000;
const OLD_SECONDS = 600;
const KB = 1024;
const GB = KB * KB * KB;
const OK = 200;
const NOT_FOUND = 404;
const SEATS = 2;
const OVER_STARTER_GB = 11;
const TEAM_TOKENS = 2_000_000;
const PERIOD_END = 1_900_000_000;
const SECRET = "whsec_test";
const HOUR = 3600;
const MIN_FREE_HOURS = 49;
const A_MINUTE = 60;

process.env.STRIPE_SECRET_KEY = "sk_test_x";
process.env.STRIPE_WEBHOOK_SECRET = SECRET;
process.env.STRIPE_PRICE_STARTER = "price_starter";
process.env.STRIPE_PRICE_TEAM = "price_team";
process.env.STRIPE_PRICE_FIRM = "price_firm";
process.env.RESEND_API_KEY = "re_test";
process.env.STAFF_EMAILS = "team@example.com";

const org = randomUUID();
const users = [randomUUID(), randomUUID()];
const stripeCalls: { method: string; path: string; body: string }[] = [];
type FakeSub = { id: string; customer: string; status: string; metadata: { org_id?: string }; items: { data: { id: string; quantity: number; price: { id: string }; current_period_end: number }[] } };
/** What the fake Stripe holds. Messages may be old or out of order; this is the truth. */
const held = { subs: new Map<string, FakeSub>(), customers: new Set<string>(), sessions: new Map<string, "open" | "complete" | "expired">(), charges: new Map<string, object>() };
const emails: { to: string; subject: string; text: string }[] = [];
const last = (path: string) => path.split("/").at(-1) ?? "";
let made = 0;

/** While set, Stripe answers subscription changes with an error. `during` runs while a change is being made. */
let stripeDown = false;
let during: (() => Promise<void>) | null = null;

/** Answers like Stripe for the calls billing makes. */
function fakeStripe(method: string, address: string): { status: number; body: unknown } {
  const { pathname: path, searchParams } = new URL(address, "http://x");
  const missing = { status: NOT_FOUND, body: { error: { message: "No such object" } } };
  if (path === "/v1/customers") {
    const id = `cus_new${++made}`;
    held.customers.add(id);
    return { status: OK, body: { id } };
  }
  if (path.startsWith("/v1/customers/")) return held.customers.has(last(path)) ? { status: OK, body: { id: last(path) } } : missing;
  if (path === "/v1/subscriptions") return { status: OK, body: { data: [...held.subs.values()].filter((s) => s.customer === searchParams.get("customer")) } };
  if (stripeDown && path.startsWith("/v1/subscriptions/")) return { status: 500, body: { error: { message: "Try later" } } };
  if (path.startsWith("/v1/subscriptions/")) return held.subs.has(last(path)) ? { status: OK, body: held.subs.get(last(path)) } : missing;
  if (path === "/v1/checkout/sessions" && method === "GET") return { status: OK, body: { data: [...held.sessions].filter(([, st]) => st === "open").map(([id]) => ({ id })) } };
  if (path === "/v1/checkout/sessions") {
    const id = `cs_${++made}`;
    held.sessions.set(id, "open");
    return { status: OK, body: { id, url: `https://stripe.test/${id}` } };
  }
  if (path.endsWith("/expire")) {
    held.sessions.set(path.split("/").at(-2) ?? "", "expired");
    return { status: OK, body: {} };
  }
  if (path.startsWith("/v1/charges/")) return { status: OK, body: held.charges.get(last(path)) };
  return { status: OK, body: { id: "x" } };
}
let server: http.Server;

type Lib = { db: typeof import("../lib/db"); billing: typeof import("../lib/billing") };
let lib: Lib;

const statusOf = (status: number) => (e: { status?: number }) => e.status === status;
const sign = (body: string, t = Math.floor(Date.now() / SECOND_MS)) => `t=${t},v1=${crypto.createHmac("sha256", SECRET).update(`${t}.${body}`).digest("hex")}`;
const event = (type: string, object: Record<string, unknown>) => JSON.stringify({ id: `evt_${randomUUID()}`, type, data: { object } });
const setOrg = (sql: string, args: unknown[] = []) => lib.db.query(`UPDATE organizations SET ${sql} WHERE id = $1`, [org, ...args]);

before(async () => {
  if (!url) return;
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      const wait = during;
      during = null;
      await wait?.();
      if (req.url === "/emails") emails.push(JSON.parse(body));
      else stripeCalls.push({ method: req.method ?? "", path: req.url ?? "", body });
      const answer = fakeStripe(req.method ?? "", req.url ?? "");
      res.writeHead(answer.status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(answer.body));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.STRIPE_API_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.RESEND_API_URL = `${process.env.STRIPE_API_URL}/emails`;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = { db: await import("../lib/db"), billing: await import("../lib/billing") };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Billing firm')", [org]);
  await Promise.all(users.map((id) => lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'B', 'x')", [id, `${id}@example.com`])));
  await Promise.all(users.map((id, i) => lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3)", [org, id, i ? "member" : "owner"])));
});

after(async () => {
  if (!url) return;
  await lib.db.query("DELETE FROM organizations WHERE id = $1", [org]);
  await lib.db.query("DELETE FROM users WHERE id = ANY($1)", [users]);
  await lib.db.getPool().end();
  server.close();
});

test("Stripe signatures: right secret and fresh time only", opts, () => {
  const body = '{"a":1}';
  assert.equal(lib.billing.verifyStripeSignature(body, sign(body), SECRET), true);
  assert.equal(lib.billing.verifyStripeSignature(body + " ", sign(body), SECRET), false);
  assert.equal(lib.billing.verifyStripeSignature(body, sign(body), "whsec_other"), false);
  assert.equal(lib.billing.verifyStripeSignature(body, sign(body, Math.floor(Date.now() / SECOND_MS) - OLD_SECONDS), SECRET), false);
  assert.equal(lib.billing.verifyStripeSignature(body, "garbage", SECRET), false);
});

test("trial: open with a banner, then read-only when it ends", opts, async () => {
  const fresh = await lib.billing.getBilling(org);
  assert.equal(fresh.status, "trialing");
  assert.equal(fresh.plan.id, "team");
  assert.equal(fresh.locked, false);
  assert.ok((fresh.banner?.text ?? "").includes("14 days left"));
  await lib.billing.assertWritable(org);
  await setOrg("trial_ends_at = now() - interval '1 hour'");
  assert.equal((await lib.billing.getBilling(org)).locked, true);
  await assert.rejects(lib.billing.assertWritable(org), statusOf(PAYMENT_REQUIRED));
});

/** Set what Stripe holds, without telling Whitlock. */
function hold(id: string, status: string, price = "price_team", customer = "cus_1"): FakeSub {
  const sub = { id, customer, status, metadata: { org_id: org }, items: { data: [{ id: `si_${id}`, quantity: SEATS, price: { id: price }, current_period_end: PERIOD_END }] } };
  held.subs.set(id, sub);
  held.customers.add(customer);
  return sub;
}
async function send(type: string, object: object) {
  const body = event(type, object as Record<string, unknown>);
  assert.equal(await lib.billing.handleWebhook(body, sign(body)), true);
}
const renewal = (subId: string) => ({ customer: "cus_1", parent: { subscription_details: { subscription: subId } } });
const count = async (action: string) => (await lib.db.withOrg(org, (db) => db.query("SELECT 1 FROM audit_events WHERE action = $1", [action]))).rowCount;

test("webhooks turn the plan on, are handled once, and track failed payments", opts, async () => {
  const body = event("customer.subscription.updated", hold("sub_1", "active", "price_firm"));
  assert.equal(await lib.billing.handleWebhook(body, "t=1,v1=bad"), false);
  assert.equal(await lib.billing.handleWebhook(body, sign(body)), true);
  const on = await lib.billing.getBilling(org);
  assert.equal(on.status, "active");
  assert.equal(on.plan.id, "firm");
  assert.equal(on.paidSeats, SEATS);
  assert.equal(on.periodEnd?.getTime(), PERIOD_END * SECOND_MS);
  assert.equal(on.locked, false);
  assert.equal(await lib.billing.hasFeature(org, "saml"), true);

  await setOrg("plan = 'starter'");
  assert.equal(await lib.billing.handleWebhook(body, sign(body)), true);
  assert.equal((await lib.billing.getBilling(org)).plan.id, "starter", "the same event id is not handled twice");
  assert.equal(await lib.billing.hasFeature(org, "saml"), false);
  await assert.rejects(lib.billing.requireFeature(org, "scim", "SCIM"), statusOf(PAYMENT_REQUIRED));

  hold("sub_1", "past_due", "price_firm");
  await send("invoice.payment_failed", renewal("sub_1"));
  const late = await lib.billing.getBilling(org);
  assert.equal(late.status, "past_due");
  assert.equal(late.locked, false);
  assert.equal(late.banner?.kind, "warn");
  await setOrg("past_due_since = now() - interval '15 days'");
  assert.equal((await lib.billing.getBilling(org)).locked, true);
  hold("sub_1", "active", "price_firm");
  await send("invoice.paid", renewal("sub_1"));
  assert.equal((await lib.billing.getBilling(org)).locked, false);

  await send("invoice.payment_failed", { customer: "cus_1" });
  assert.equal((await lib.billing.getBilling(org)).status, "active", "an invoice sent by hand does not touch the plan");

  await send("customer.subscription.deleted", hold("sub_1", "canceled", "price_firm"));
  assert.equal((await lib.billing.getBilling(org)).locked, true);
});

test("a late message cannot bring back an old plan", opts, async () => {
  const old = structuredClone(hold("sub_2", "active", "price_starter"));
  hold("sub_2", "active", "price_team");
  await send("customer.subscription.updated", held.subs.get("sub_2")!);
  await send("customer.subscription.updated", old);
  assert.equal((await lib.billing.getBilling(org)).plan.id, "team");
});

test("an old subscription that ends does not lock a firm that pays for a new one", opts, async () => {
  await send("customer.subscription.deleted", hold("sub_1", "canceled"));
  await send("customer.subscription.updated", hold("sub_1", "past_due"));
  const now = await lib.billing.getBilling(org);
  assert.equal(now.status, "active");
  assert.equal(now.locked, false);
});

test("checkout: one open page at a time, and never a second subscription", opts, async () => {
  const owner = { id: users[0], email: "o@example.com" };
  held.subs.clear();
  held.customers.clear();
  await setOrg("billing_status = 'canceled', stripe_customer_id = 'cus_gone'");
  stripeCalls.length = 0;
  await Promise.all([lib.billing.startCheckout(org, owner, "team"), lib.billing.startCheckout(org, owner, "firm")]);
  assert.equal([...held.sessions.values()].filter((s) => s === "open").length, 1, "opening a page closes the one before it");
  assert.equal(held.customers.size, 1, "a customer Stripe no longer has is made again, once");
  const form = new URLSearchParams(stripeCalls.filter((c) => c.path === "/v1/checkout/sessions" && c.method === "POST")[0].body);
  assert.equal(form.get("customer"), [...held.customers][0]);
  assert.equal(form.get("line_items[0][quantity]"), String(SEATS));
  assert.equal(form.get("tax_id_collection[enabled]"), "true");
  assert.equal(form.get("automatic_tax[enabled]"), null);

  process.env.STRIPE_TAX = "on";
  stripeCalls.length = 0;
  await lib.billing.startCheckout(org, owner, "team");
  delete process.env.STRIPE_TAX;
  assert.ok(stripeCalls.some((c) => new URLSearchParams(c.body).get("automatic_tax[enabled]") === "true"));

  // Paid a moment ago; the message from Stripe has not arrived.
  hold("sub_3", "active", "price_firm", [...held.customers][0]);
  await assert.rejects(lib.billing.startCheckout(org, owner, "team"), /already has a subscription/);
  assert.equal((await lib.billing.getBilling(org)).plan.id, "firm", "and the plan is turned on");
});

const billingRow = async () =>
  (await lib.db.query<{ billing_status: string; stripe_customer_id: string | null; stripe_subscription_id: string | null; trial_ends_at: Date }>("SELECT billing_status, stripe_customer_id, stripe_subscription_id, trial_ends_at FROM organizations WHERE id = $1", [org]))[0];
/** The end of the free days that the next checkout page asks Stripe for, in seconds. Null when it asks for none. */
async function askedTrialEnd(): Promise<number | null> {
  stripeCalls.length = 0;
  await lib.billing.startCheckout(org, { id: users[0], email: "o@example.com" }, "team");
  const form = new URLSearchParams(stripeCalls.find((c) => c.path === "/v1/checkout/sessions" && c.method === "POST")?.body);
  const end = form.get("subscription_data[trial_end]");
  return end === null ? null : Number(end);
}
const inHours = (h: number) => Date.now() / SECOND_MS + h * HOUR;
const near = (got: number | null, want: number) => assert.ok(got !== null && Math.abs(got - want) < A_MINUTE, `${got} is not near ${want}`);

test("buying during the trial keeps the free days left, for the first subscription only", opts, async () => {
  const before = await billingRow();
  held.subs.clear();
  held.customers.add("cus_1");
  await setOrg("billing_status = 'trialing', stripe_customer_id = 'cus_1', stripe_subscription_id = NULL, trial_ends_at = now() + interval '10 days'");
  near(await askedTrialEnd(), inHours(240));

  await setOrg("trial_ends_at = now() + interval '3 hours'");
  near(await askedTrialEnd(), inHours(MIN_FREE_HOURS));

  await setOrg("trial_ends_at = now() - interval '1 minute'");
  assert.equal(await askedTrialEnd(), null, "a trial that is over is charged at once");

  await setOrg("trial_ends_at = now() + interval '10 days'");
  hold("sub_never", "incomplete_expired");
  near(await askedTrialEnd(), inHours(240));
  hold("sub_before", "canceled");
  assert.equal(await askedTrialEnd(), null, "Stripe already had a subscription");
  held.subs.clear();
  await setOrg("stripe_subscription_id = 'sub_before'");
  assert.equal(await askedTrialEnd(), null, "Whitlock already had a subscription");
  await setOrg("stripe_subscription_id = NULL, billing_status = 'canceled'");
  assert.equal(await askedTrialEnd(), null, "canceling and buying again gives no second trial");

  await setOrg("billing_status = $2, stripe_customer_id = $3, stripe_subscription_id = $4, trial_ends_at = $5", [before.billing_status, before.stripe_customer_id, before.stripe_subscription_id, before.trial_ends_at]);
});

test("a subscription in its free days is a full plan, through its first payment", opts, async () => {
  const before = await billingRow();
  const kept = new Map(held.subs);
  held.subs.clear();
  await setOrg("billing_status = 'trialing', stripe_customer_id = 'cus_1', stripe_subscription_id = NULL, trial_ends_at = now() - interval '1 hour'");
  await send("customer.subscription.created", hold("sub_free", "trialing", "price_firm"));
  await send("invoice.paid", renewal("sub_free"));
  const free = await lib.billing.getBilling(org);
  assert.equal(free.status, "active");
  assert.equal(free.plan.id, "firm");
  assert.equal(free.locked, false, "even after the trial's own end");
  assert.equal(free.banner, null, "nothing asks it to pick a plan");
  hold("sub_free", "past_due", "price_firm");
  await send("invoice.payment_failed", renewal("sub_free"));
  assert.equal((await lib.billing.getBilling(org)).status, "past_due", "a first payment that fails is followed up like any other");
  hold("sub_free", "active", "price_firm");
  await send("invoice.paid", renewal("sub_free"));
  assert.equal((await lib.billing.getBilling(org)).status, "active");
  await send("customer.subscription.deleted", hold("sub_free", "canceled", "price_firm"));
  assert.equal((await lib.billing.getBilling(org)).locked, true, "canceled before the first payment");
  held.subs.clear();
  kept.forEach((s, id) => held.subs.set(id, s));
  await setOrg("billing_status = $2, stripe_customer_id = $3, stripe_subscription_id = $4, trial_ends_at = $5, plan = 'firm', past_due_since = NULL", [before.billing_status, before.stripe_customer_id, before.stripe_subscription_id, before.trial_ends_at]);
});

test("the team hears about refunds, disputes and fraud warnings", opts, async () => {
  const customer = [...held.customers][0];
  held.charges.set("ch_1", { id: "ch_1", customer, payment_intent: "pi_1" });
  emails.length = 0;
  await send("charge.refunded", { id: "ch_1", customer, payment_intent: "pi_1" });
  await send("charge.dispute.created", { id: "dp_1", charge: "ch_1" });
  await send("radar.early_fraud_warning.created", { id: "issfr_1", charge: "ch_1" });
  assert.deepEqual(emails.map((e) => e.subject), ["Payment refunded: Billing firm", "Payment disputed: Billing firm", "Possible card fraud: Billing firm"]);
  assert.ok(emails.every((e) => e.to === "team@example.com" && e.text.includes("/payments/pi_1")));
  assert.equal(await count("billing.refunded"), 1);
  assert.equal(await count("billing.disputed"), 1);
  assert.equal((await lib.billing.getBilling(org)).locked, false, "a person decides, so the firm keeps working");
});

test("closing a firm whose plan already ended does not ask Stripe for anything", opts, async () => {
  await setOrg("billing_status = 'canceled'");
  stripeCalls.length = 0;
  await lib.billing.setRenewal(org, false);
  await lib.billing.cancelNow(org);
  assert.equal(stripeCalls.length, 0);
});

test("turning billing on gives firms on an old trial a full new one, once", opts, async () => {
  await lib.db.query("DELETE FROM billing_start");
  await setOrg("billing_status = 'trialing', trial_ends_at = now() - interval '90 days'");
  assert.equal((await lib.billing.getBilling(org)).locked, true);
  await lib.billing.openBilling();
  assert.equal((await lib.billing.getBilling(org)).daysLeft, 14);
  await setOrg("trial_ends_at = now() - interval '1 day'");
  await lib.billing.openBilling();
  assert.equal((await lib.billing.getBilling(org)).locked, true, "only the first time");
});

test("every Stripe setting the code reads reaches the server", () => {
  const code = readdirSync("lib").filter((f) => f.endsWith(".ts")).map((f) => readFileSync(`lib/${f}`, "utf8")).join("\n");
  // Matches a Stripe setting name, as in "STRIPE_PRICE_TEAM". Rejects "stripe_events".
  // https://regex101.com/?regex=%5CbSTRIPE_%5BA-Z_%5D%2B%5Cb&flags=g&testString=STRIPE_PRICE_TEAM
  const names = new Set(code.match(/\bSTRIPE_[A-Z_]+\b/g));
  ["STRIPE_VERSION", "STRIPE_API_URL", "STRIPE_PRICE_"].forEach((n) => names.delete(n)); // a constant, a test address, and words in a message
  const compose = readFileSync("deploy/docker-compose.yaml", "utf8");
  assert.ok(names.size >= 6, [...names].join());
  assert.deepEqual([...names].filter((n) => !compose.includes(`${n}: "\${${n}:-}"`)), []);
});

test("plan limits: AI allowance per member, storage per firm", opts, async () => {
  await setOrg("plan = 'team', billing_status = 'active'");
  assert.equal(await lib.billing.planTokenLimit(org), TEAM_TOKENS * users.length);
  await lib.billing.checkStorage(org, GB);
  await setOrg("plan = 'starter'");
  await assert.rejects(lib.billing.checkStorage(org, OVER_STARTER_GB * GB), statusOf(PAYMENT_REQUIRED));
  assert.ok((await lib.billing.storageProblem(org, OVER_STARTER_GB * GB)).includes("10 GB"));
});

test("seats follow the member count, with proration", opts, async () => {
  stripeCalls.length = 0;
  await setOrg("billing_status = 'active', stripe_item_id = 'si_1', seats = 1");
  await lib.billing.syncSeats(org);
  assert.equal(stripeCalls.length, 1);
  assert.equal(stripeCalls[0].path, "/v1/subscription_items/si_1");
  const form = new URLSearchParams(stripeCalls[0].body);
  assert.equal(form.get("quantity"), "2");
  assert.equal(form.get("proration_behavior"), "create_prorations");
  await lib.billing.syncSeats(org);
  assert.equal(stripeCalls.length, 1, "no call when seats already match");
});

test("someone who joins while the seats are being updated is counted too", opts, async () => {
  stripeCalls.length = 0;
  const late = randomUUID();
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Late', 'x')", [late, `${late}@example.com`]);
  await setOrg("billing_status = 'active', stripe_item_id = 'si_1', seats = 1");
  during = async () => void (await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [org, late]));
  await lib.billing.syncSeats(org);
  assert.deepEqual(stripeCalls.map((c) => new URLSearchParams(c.body).get("quantity")), ["2", "3"]);
  await lib.db.query("DELETE FROM users WHERE id = $1", [late]);
});

test("a message cut off half way is handled when Stripe sends it again", opts, async () => {
  stripeCalls.length = 0;
  held.customers.add("cus_cut");
  held.subs.set("sub_cut", { id: "sub_cut", customer: "cus_cut", status: "active", metadata: { org_id: org }, items: { data: [{ id: "si_cut", quantity: 2, price: { id: "price_team" }, current_period_end: PERIOD_END }] } });
  const body = event("customer.subscription.updated", held.subs.get("sub_cut") as unknown as Record<string, unknown>);
  const id = (JSON.parse(body) as { id: string }).id;
  await lib.db.query("INSERT INTO stripe_events (id, type) VALUES ($1, 'customer.subscription.updated')", [id]);
  await assert.rejects(lib.billing.handleWebhook(body, sign(body)), /still being handled/);
  assert.equal(stripeCalls.length, 0, "another server may be working on it");
  await lib.db.query("UPDATE stripe_events SET created_at = now() - interval '10 minutes' WHERE id = $1", [id]);
  assert.equal(await lib.billing.handleWebhook(body, sign(body)), true);
  const calls = stripeCalls.length;
  assert.ok(calls > 0, "the work was done");
  assert.equal(await lib.billing.handleWebhook(body, sign(body)), true);
  assert.equal(stripeCalls.length, calls, "and only once");
});

test("closing a firm and keeping it reach Stripe even when the first try fails", opts, async () => {
  const data = await import("../lib/data-controls");
  const jobs = await import("../lib/jobs");
  await import("../lib/job-handlers");
  const owner = users[0];
  held.subs.set("sub_1", { id: "sub_1", customer: "cus_1", status: "active", metadata: { org_id: org }, items: { data: [] } });
  await setOrg("billing_status = 'active', stripe_subscription_id = 'sub_1', delete_after = NULL");
  const runJob = async () => {
    await lib.db.query("UPDATE jobs SET run_after = now() WHERE kind = 'billing-renewal' AND status = 'queued'");
    await jobs.drainJobs();
  };
  const told = () => stripeCalls.filter((c) => c.path === "/v1/subscriptions/sub_1").map((c) => new URLSearchParams(c.body).get("cancel_at_period_end"));
  stripeCalls.length = 0;
  stripeDown = true;
  const when = await data.closeFirm(org, owner, "Billing firm");
  assert.equal(await data.renewalPending(org), true, "the owner sees a note");
  stripeDown = false;
  await runJob();
  assert.equal(told().at(-1), "true");
  assert.equal(await data.renewalPending(org), false);

  const calls = told().length;
  assert.deepEqual(await data.closeFirm(org, owner, "Billing firm"), when, "closing again changes nothing");
  await runJob();
  assert.equal(told().length, calls, "and Stripe is not asked twice");

  stripeDown = true;
  await data.undoClose(org, owner);
  assert.equal(await data.closingInfo(org), null);
  assert.equal(await data.renewalPending(org), true);
  await runJob();
  assert.equal(await data.renewalPending(org), true, "a try that fails is kept");
  stripeDown = false;
  await runJob();
  assert.equal(told().at(-1), "false");
  assert.equal(await data.renewalPending(org), false);
});

test("one day is a day", opts, async () => {
  const { billingView } = await import("../lib/billing-view");
  await setOrg("billing_status = 'trialing', trial_ends_at = now() + interval '20 hours'");
  assert.equal((await billingView(org, true, false)).statusText, "Free trial, 1 day left");
  await setOrg("billing_status = 'past_due', past_due_since = now() - interval '13 days 4 hours'");
  assert.match((await lib.billing.getBilling(org)).banner?.text ?? "", /within 1 day to/);
});

test("the AI price and rate limit settings reach the server", () => {
  const compose = readFileSync("deploy/docker-compose.yaml", "utf8");
  const names = ["AI_PRICE_INPUT", "AI_PRICE_OUTPUT", "AI_PRICE_CACHE_READ", "AI_PRICE_CACHE_WRITE", "RATE_PER_PERSON_MINUTE", "RATE_PER_FIRM_MINUTE"];
  assert.deepEqual(names.filter((n) => !compose.includes(`${n}: "\${${n}:-}"`)), []);
});

test("a closed firm is deleted only once Stripe has ended its plan", opts, async () => {
  const data = await import("../lib/data-controls");
  const firm = randomUUID();
  await lib.db.query("INSERT INTO organizations (id, name, billing_status, stripe_subscription_id) VALUES ($1, 'Leaving', 'active', 'sub_leaving')", [firm]);
  const there = async () => (await lib.db.query("SELECT 1 FROM organizations WHERE id = $1", [firm])).length;
  stripeDown = true;
  await assert.rejects(data.purgeFirm(firm));
  assert.equal(await there(), 1);
  stripeDown = false;
  stripeCalls.length = 0;
  await data.purgeFirm(firm);
  assert.ok(stripeCalls.some((c) => c.method === "DELETE" && c.path === "/v1/subscriptions/sub_leaving"));
  assert.equal(await there(), 0);
});
