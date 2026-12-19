// Billing: trial and read-only rules, Stripe webhooks, plan limits and seat sync (with a fake Stripe).
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import crypto, { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const PAYMENT_REQUIRED = 402;
const SECOND_MS = 1000;
const OLD_SECONDS = 600;
const KB = 1024;
const GB = KB * KB * KB;
const OK = 200;
const SEATS = 2;
const OVER_STARTER_GB = 11;
const TEAM_TOKENS = 2_000_000;
const PERIOD_END = 1_900_000_000;
const SECRET = "whsec_test";

process.env.STRIPE_SECRET_KEY = "sk_test_x";
process.env.STRIPE_WEBHOOK_SECRET = SECRET;
process.env.STRIPE_PRICE_STARTER = "price_starter";
process.env.STRIPE_PRICE_TEAM = "price_team";
process.env.STRIPE_PRICE_FIRM = "price_firm";

const org = randomUUID();
const users = [randomUUID(), randomUUID()];
const stripeCalls: { path: string; body: string }[] = [];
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
    req.on("end", () => {
      stripeCalls.push({ path: req.url ?? "", body });
      res.writeHead(OK, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id: "x", url: "https://stripe.test/session" }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.STRIPE_API_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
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

test("webhooks turn the plan on, are handled once, and track failed payments", opts, async () => {
  const sub = {
    id: "sub_1",
    customer: "cus_1",
    status: "active",
    metadata: { org_id: org },
    current_period_end: PERIOD_END,
    items: { data: [{ id: "si_1", quantity: SEATS, price: { id: "price_firm" } }] },
  };
  const body = event("customer.subscription.updated", sub);
  assert.equal(await lib.billing.handleWebhook(body, "t=1,v1=bad"), false);
  assert.equal(await lib.billing.handleWebhook(body, sign(body)), true);
  const on = await lib.billing.getBilling(org);
  assert.equal(on.status, "active");
  assert.equal(on.plan.id, "firm");
  assert.equal(on.paidSeats, SEATS);
  assert.equal(on.locked, false);
  assert.equal(await lib.billing.hasFeature(org, "saml"), true);

  await setOrg("plan = 'starter'");
  assert.equal(await lib.billing.handleWebhook(body, sign(body)), true);
  assert.equal((await lib.billing.getBilling(org)).plan.id, "starter", "the same event id is not handled twice");
  assert.equal(await lib.billing.hasFeature(org, "saml"), false);
  await assert.rejects(lib.billing.requireFeature(org, "scim", "SCIM"), statusOf(PAYMENT_REQUIRED));

  const failed = event("invoice.payment_failed", { customer: "cus_1" });
  await lib.billing.handleWebhook(failed, sign(failed));
  const late = await lib.billing.getBilling(org);
  assert.equal(late.status, "past_due");
  assert.equal(late.locked, false);
  assert.equal(late.banner?.kind, "warn");
  await setOrg("past_due_since = now() - interval '15 days'");
  assert.equal((await lib.billing.getBilling(org)).locked, true);
  const paid = event("invoice.paid", { customer: "cus_1" });
  await lib.billing.handleWebhook(paid, sign(paid));
  assert.equal((await lib.billing.getBilling(org)).locked, false);

  const ended = event("customer.subscription.deleted", { ...sub, status: "canceled" });
  await lib.billing.handleWebhook(ended, sign(ended));
  assert.equal((await lib.billing.getBilling(org)).locked, true);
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
  const url2 = await lib.billing.startCheckout(org, { id: users[0], email: "o@example.com" }, "team").catch((e: Error) => e.message);
  assert.ok(String(url2).includes("already has a subscription"));
});
