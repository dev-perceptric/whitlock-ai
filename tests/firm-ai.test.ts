// A firm's own Anthropic key: checked with Anthropic before saving, stored sealed, used for that
// firm's AI calls only, and the plan's AI allowance stops applying. Zero retention can be marked.
// A fake Anthropic answers through a fake fetch.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;
const KEY_BYTES = 32;
process.env.CONNECTOR_KEY = randomBytes(KEY_BYTES).toString("hex");

const OK = 200;
const UNAUTHORIZED = 401;
const LIMIT = 10;
const USED = 50;
const GOOD_KEY = "sk-ant-api03-good-firm-key-0000-wxyz";
const BAD_KEY = "sk-ant-api03-revoked-firm-key-0000-abcd";

const orgA = randomUUID();
const orgB = randomUUID();
const owner = randomUUID();
const seenKeys: string[] = [];

const realFetch = globalThis.fetch;
const fakeAnthropic: typeof fetch = async (input, init) => {
  const u = new URL(input instanceof Request ? input.url : String(input));
  if (u.host !== "api.anthropic.com") return realFetch(input, init);
  const headers = new Headers(input instanceof Request ? input.headers : init?.headers);
  const key = headers.get("x-api-key") ?? (headers.get("authorization") ?? "").replace("Bearer ", "");
  seenKeys.push(key);
  if (key !== GOOD_KEY) return new Response(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }), { status: UNAUTHORIZED, headers: { "content-type": "application/json" } });
  return new Response(JSON.stringify({ data: [], has_more: false, first_id: null, last_id: null }), { status: OK, headers: { "content-type": "application/json" } });
};

/** The call fails with a message that holds this text. */
async function rejectsWith(p: Promise<unknown>, text: string): Promise<void> {
  await assert.rejects(p, (err: Error) => err.message.toLowerCase().includes(text.toLowerCase()));
}

type Lib = {
  db: typeof import("../lib/db");
  firm: typeof import("../lib/firm-ai");
  usage: typeof import("../lib/usage");
  ai: typeof import("../lib/ai");
};
let lib: Lib;

before(async () => {
  if (!url) return;
  globalThis.fetch = fakeAnthropic;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = { db: await import("../lib/db"), firm: await import("../lib/firm-ai"), usage: await import("../lib/usage"), ai: await import("../lib/ai") };
  await lib.db.query("INSERT INTO organizations (id, name, settings) VALUES ($1, 'Own key firm', $3), ($2, 'Other firm', $3)", [orgA, orgB, JSON.stringify({ ai_token_limit: LIMIT })]);
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1::uuid, $1::text || '@example.com', 'Olu', 'x')", [owner]);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner')", [orgA, owner]);
  const month = lib.usage.monthKey(new Date());
  const used = (org: string) => lib.db.withOrg(org, (db) => db.query("INSERT INTO ai_usage (org_id, month, input_tokens, output_tokens, calls) VALUES ($1, $2, $3, 0, 1)", [org, month, USED]));
  await used(orgA);
  await used(orgB);
});

after(async () => {
  globalThis.fetch = realFetch;
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = $1", [owner]);
  await lib.db.getPool().end();
});

test("a key that is not an Anthropic key, or that Anthropic refuses, is not saved", opts, async () => {
  await rejectsWith(lib.firm.setFirmAi(orgA, owner, { key: "hello", zdr: false }), "starts with");
  await rejectsWith(lib.firm.setFirmAi(orgA, owner, { key: BAD_KEY, zdr: false }), "did not accept");
  assert.equal((await lib.firm.firmAiView(orgA)).own, false);
  await rejectsWith(lib.firm.setFirmAi(orgA, owner, { zdr: true }), "add your firm's anthropic key first");
});

test("a good key is checked with Anthropic, stored sealed and shown only by its last 4 characters", opts, async () => {
  const view = await lib.firm.setFirmAi(orgA, owner, { key: GOOD_KEY, zdr: true });
  assert.equal(seenKeys.at(-1), GOOD_KEY, "the key was checked with Anthropic");
  assert.deepEqual({ own: view.own, hint: view.hint, zdr: view.zdr }, { own: true, hint: "wxyz", zdr: true });
  assert.ok(!JSON.stringify(view).includes(GOOD_KEY), "the view never holds the key");
  const stored = await lib.db.withOrg(orgA, (db) => db.query<{ sealed: string }>("SELECT sealed FROM firm_ai_keys"));
  assert.ok(!stored.rows[0].sealed.includes(GOOD_KEY), "the key is stored sealed");
  assert.equal((await lib.db.withOrg(orgB, (db) => db.query("SELECT 1 FROM firm_ai_keys"))).rowCount, 0, "another firm cannot read the row");
});

test("the firm's AI calls use its own key, and the plan allowance no longer stops them", opts, async () => {
  await lib.usage.inOrg(orgA, async () => {
    assert.equal(lib.ai.aiMode(), "claude", "AI is on without a server key");
    assert.equal(lib.ai.claude().apiKey, GOOD_KEY);
    await lib.usage.guardUsage();
  });
  assert.equal(await lib.firm.firmAiMode(orgA), "claude");
});

test("another firm stays on the server's setup and its allowance", opts, async () => {
  await lib.usage.inOrg(orgB, async () => {
    assert.equal(lib.ai.aiMode(), "demo");
    await rejectsWith(lib.usage.guardUsage(), "used its AI allowance");
  });
  assert.equal(await lib.firm.firmAiMode(orgB), "demo");
});

test("zero retention can be turned off on its own, and removing the key goes back to the server's", opts, async () => {
  assert.equal((await lib.firm.setFirmAi(orgA, owner, { zdr: false })).zdr, false);
  assert.equal((await lib.firm.removeFirmAi(orgA)).own, false);
  await lib.usage.inOrg(orgA, async () => {
    assert.equal(lib.ai.aiMode(), "demo");
    await rejectsWith(lib.usage.guardUsage(), "used its AI allowance");
  });
});

test("tokens used on the firm's own key do not count toward the plan's allowance", opts, async () => {
  await lib.firm.setFirmAi(orgA, owner, { key: GOOD_KEY, zdr: false });
  const before = await lib.usage.usageSummary(orgA);
  await lib.usage.inOrg(orgA, () => lib.usage.trackUsage({ input_tokens: USED, output_tokens: USED }));
  const own = await lib.usage.usageSummary(orgA);
  assert.deepEqual([own.tokens, own.ownKeyTokens - before.ownKeyTokens], [before.tokens, USED + USED]);
  await lib.firm.removeFirmAi(orgA);
  await lib.usage.inOrg(orgA, () => lib.usage.trackUsage({ input_tokens: USED, output_tokens: 0 }));
  const after = await lib.usage.usageSummary(orgA);
  assert.deepEqual([after.tokens, after.ownKeyTokens], [before.tokens + USED, own.ownKeyTokens]);
});

test("when the firm's key can't be opened, AI stops and the owner is told, and no other key is used", opts, async () => {
  await lib.firm.setFirmAi(orgA, owner, { key: GOOD_KEY, zdr: false });
  await lib.db.withOrg(orgA, (db) => db.query("UPDATE firm_ai_keys SET sealed = 'not a sealed key'"));
  const notices = async () => (await lib.db.withOrg(orgA, (db) => db.query("SELECT 1 FROM notifications WHERE user_id = $1 AND kind = 'ai_key'", [owner]))).rows.length;
  await lib.usage.inOrg(orgA, async () => {
    assert.equal(lib.ai.aiMode(), "claude", "no demo answers either");
    assert.throws(() => lib.ai.claude(), /can't be opened/);
    await rejectsWith(lib.usage.guardUsage(), "can't be opened");
    await rejectsWith(lib.usage.guardUsage(), "can't be opened");
  });
  process.env.ANTHROPIC_API_KEY = "sk-ant-server";
  try {
    await lib.usage.inOrg(orgA, async () => assert.throws(() => lib.ai.claude(), /can't be opened/));
  } finally {
    delete process.env.ANTHROPIC_API_KEY;
  }
  assert.equal(await notices(), 1, "one notice, not one per call");
  const view = await lib.firm.firmAiView(orgA);
  assert.deepEqual([view.own, view.broken, view.hint], [true, true, "wxyz"]);
  assert.equal((await lib.firm.setFirmAi(orgA, owner, { key: GOOD_KEY, zdr: false })).broken, false, "adding the key again fixes it");
  await lib.firm.removeFirmAi(orgA);
});
