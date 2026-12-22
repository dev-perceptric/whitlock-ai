// Where AI use goes: by matter, by person and by kind of work, with an estimated cost.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { costOf, money, pricesFrom } from "../lib/ai-price";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;
const MILLION = 1_000_000;

test("a cost counts plain input, saved input, reused input and output at their own prices", () => {
  const p = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 };
  assert.equal(costOf({ input: MILLION, output: MILLION, cacheRead: MILLION, cacheWrite: MILLION }, p), 29.2);
  assert.equal(costOf({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, p), 0);
});

test("prices are known for the built-in model, and must be given for any other", () => {
  assert.equal(pricesFrom({}, true)?.input, 4);
  assert.equal(pricesFrom({}, false), null);
  assert.deepEqual(pricesFrom({ AI_PRICE_INPUT: "2", AI_PRICE_OUTPUT: "10" }, false), { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 });
  assert.equal(pricesFrom({ AI_PRICE_INPUT: "two", AI_PRICE_OUTPUT: "10" }, false), null);
});

test("small costs are never shown as free", () => {
  assert.equal(money(0), "$0.00");
  assert.equal(money(0.004), "under $0.01");
  assert.equal(money(1234.5), "$1,234.50");
});

const [org, other, owner, member] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const [matterA, matterB, vaultA, docA, chatFree] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
let usage: typeof import("../lib/usage");
let report: typeof import("../lib/usage-report");
let dbx: typeof import("../lib/db");

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  [usage, report, dbx] = await Promise.all([import("../lib/usage"), import("../lib/usage-report"), import("../lib/db")]);
  await dbx.query("INSERT INTO organizations (id, name) VALUES ($1, 'Usage firm'), ($2, 'Other firm')", [org, other]);
  await dbx.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Olive', 'x'), ($3, $4, 'Max', 'x')", [owner, `${owner}@example.com`, member, `${member}@example.com`]);
  await dbx.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member')", [org, owner, member]);
  await dbx.withOrg(org, async (db) => {
    await db.query("INSERT INTO matters (id, org_id, name, number) VALUES ($1, $3, 'Acme lease', '001'), ($2, $3, 'Birch sale', '002')", [matterA, matterB, org]);
    await db.query("INSERT INTO vaults (id, org_id, name, created_by, matter_id) VALUES ($1, $2, 'Lease files', $3, $4)", [vaultA, org, owner, matterA]);
    await db.query("INSERT INTO documents (id, org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, $3, 'a.txt', 'text/plain', 5, 'x', 'ready')", [docA, org, vaultA]);
    await db.query("INSERT INTO chats (id, org_id, user_id, title) VALUES ($1, $2, $3, 'No matter')", [chatFree, org, member]);
  });
  const call = (input: number, output: number) => () => usage.trackUsage({ input_tokens: input, output_tokens: output, cache_read_input_tokens: 10, cache_creation_input_tokens: 5 });
  await usage.inOrg(org, () => usage.inScope({ documentId: docA }, call(100, 20)), owner);
  await usage.inOrg(org, () => usage.inScope({ vaultId: vaultA, task: "Case facts" }, call(200, 40)), member);
  await usage.inOrg(org, () => usage.inScope({ matterId: matterB }, call(50, 5)), owner);
  await usage.inOrg(org, () => usage.inScope({ chatId: chatFree }, call(10, 1)), member);
  await usage.inOrg(org, call(1, 1));
});
after(async () => {
  if (url) await dbx.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[org, other]]);
});

test("AI use is filed under the matter the work belongs to", opts, async () => {
  const r = await report.usageReport(org, owner);
  const by = Object.fromEntries(r.matters.map((m) => [m.name, m.tokens]));
  assert.deepEqual(by, { "Acme lease": 390, "Birch sale": 70, "No matter": 43 });
  assert.equal(r.matters[0].name, "Acme lease", "the busiest matter is first");
  assert.equal(r.total.tokens, 503);
  assert.equal(r.total.calls, 5);
  assert.equal(r.earlier, 0);
});

test("AI use is shown by person and by kind of work, and adds up to the same total", opts, async () => {
  const r = await report.usageReport(org, owner);
  assert.deepEqual(r.people.map((p) => [p.name, p.tokens]), [["Max", 281], ["Olive", 205], ["Background work", 17]]);
  assert.equal(r.kinds.find((k) => k.name === "Case facts")?.tokens, 255);
  assert.equal(r.kinds.find((k) => k.name === "Threads")?.tokens, 26);
  for (const list of [r.matters, r.people, r.kinds]) assert.equal(list.reduce((n, x) => n + x.tokens, 0), r.total.tokens);
});

test("uploads are counted per person for the month, also for someone who never used the AI", opts, async () => {
  const una = randomUUID();
  const add = (by: string, when: string) =>
    dbx.withOrg(org, (db) =>
      db.query("INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status, created_by, created_at) VALUES ($1, $2, 'u.txt', 'text/plain', 5, 'x', 'ready', $3, $4)", [org, vaultA, by, when]),
    );
  await dbx.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Una', 'x')", [una, `${una}@example.com`]);
  await dbx.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [org, una]);
  const now = new Date().toISOString();
  await add(member, now);
  await add(una, now);
  await add(una, now);
  await add(owner, "2020-01-05T00:00:00Z");
  const r = await report.usageReport(org, owner);
  assert.deepEqual(r.people.map((p) => [p.name, p.uploads]), [["Max", 1], ["Olive", 0], ["Background work", 0], ["Una", 2]]);
  assert.equal(r.people.at(-1)?.tokens, 0);
  assert.deepEqual((await report.usageReport(org, owner, "2020-01-01")).people.map((p) => [p.name, p.uploads]), [["Olive", 1]]);
  assert.deepEqual((await report.usageReport(other, owner)).people, [], "another firm's uploads stay out");
  await dbx.withOrg(org, (db) => db.query("DELETE FROM documents WHERE filename = 'u.txt'"));
});

test("the name of a matter the reader is walled off from stays hidden, and its use still counts", opts, async () => {
  await dbx.withOrg(org, (db) => db.query("INSERT INTO walls (org_id, matter_id, user_id, reason) VALUES ($1, $2, $3, 'conflict')", [org, matterB, owner]));
  const r = await report.usageReport(org, owner);
  assert.ok(!JSON.stringify(r).includes("Birch"));
  assert.equal(r.total.tokens, 503);
  await dbx.withOrg(org, (db) => db.query("DELETE FROM walls WHERE matter_id = $1", [matterB]));
});

test("a month from before details were kept says how much is not split", opts, async () => {
  await dbx.withOrg(org, (db) => db.query("INSERT INTO ai_usage (org_id, month, input_tokens, output_tokens, calls) VALUES ($1, '2026-01-01', 900, 100, 3)", [org]));
  const r = await report.usageReport(org, owner, "2026-01-01");
  assert.deepEqual([r.total.tokens, r.earlier, r.matters.length], [1000, 1000, 0]);
  assert.ok(r.months.includes("2026-01-01"));
  assert.equal((await report.usageReport(org, owner, "not-a-month")).month, usage.monthKey(new Date()));
});

test("deleting a matter keeps its past use, and another firm sees none of it", opts, async () => {
  await dbx.withOrg(org, (db) => db.query("DELETE FROM matters WHERE id = $1", [matterB]));
  assert.equal((await report.usageReport(org, owner)).total.tokens, 503);
  assert.equal((await report.usageReport(other, owner)).total.tokens, 0);
});

test("my activity shows only my own work", opts, async () => {
  const { audit } = await import("../lib/audit");
  await dbx.withOrg(org, async (db) => {
    await audit(db, org, owner, "document.opened", "Olive file");
    await audit(db, org, member, "document.opened", "Max file");
  });
  const mine = await report.myActivity(org, member);
  assert.deepEqual(mine.events.map((e) => e.target), ["Max file"]);
  assert.equal(mine.months[0].tokens, 281);
});

test("a request is filed under the file, Vault, matter, thread or table in its address", opts, () => {
  assert.deepEqual(usage.scopeOfPath(`/api/documents/${docA}/terms`), { documentId: docA });
  assert.deepEqual(usage.scopeOfPath(`/api/matters/${matterA}`), { matterId: matterA });
  assert.deepEqual(usage.scopeOfPath("/api/documents/zip"), {}, "not every second part is an id");
  assert.deepEqual(usage.scopeOfPath("/api/translate"), {});
});
