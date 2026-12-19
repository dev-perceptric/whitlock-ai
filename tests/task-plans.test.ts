// Plan mode: plan first, edits change what runs, background runs with stop and resume,
// notes and cost, and the due diligence memo. Demo mode (no AI key).
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const NOT_FOUND = 404;
const CONFLICT = 409;
const FILES = 3;
const DD_COLUMNS = 7;
const FAKE_IN = 120;
const FAKE_OUT = 30;

const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), "wl-plan-"));
process.env.STORAGE_DIR = storageDir;
delete process.env.S3_BUCKET;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.RESEND_API_KEY;

const org = randomUUID();
const otherOrg = randomUUID();
const owner = randomUUID();
const outsider = randomUUID();

type Lib = {
  db: typeof import("../lib/db");
  ob: typeof import("../lib/onboarding");
  chats: typeof import("../lib/chats");
  plans: typeof import("../lib/task-plans");
  usage: typeof import("../lib/usage");
  sources: typeof import("../lib/sources");
};
let lib: Lib;
let vaultId = "";

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    ob: await import("../lib/onboarding"),
    chats: await import("../lib/chats"),
    plans: await import("../lib/task-plans"),
    usage: await import("../lib/usage"),
    sources: await import("../lib/sources"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Plan firm'), ($2, 'Other firm')", [org, otherOrg]);
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Pia Plan', 'x'), ($3, $4, 'Oz Other', 'x')", [owner, `${owner}@example.com`, outsider, `${outsider}@example.com`]);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($3, $4, 'owner')", [org, owner, otherOrg, outsider]);
  vaultId = await lib.ob.seedSample(org, owner);
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[org, otherOrg]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[owner, outsider]]);
  fs.rmSync(storageDir, { recursive: true, force: true });
  await lib.db.getPool().end();
});

const newChat = (question: string) => lib.chats.createChat(org, owner, vaultId, question, lib.sources.NO_SOURCES);
const planJobs = (planId: string) => lib.db.query<{ n: number }>("SELECT count(*)::int AS n FROM jobs WHERE kind = 'task-plan' AND payload->>'planId' = $1", [planId]);
const status = (e: { status?: number }, s: number) => e.status === s;
const draftOpts = () => ({ mode: "ask" as const, outside: lib.sources.NO_SOURCES, speed: "standard" as const, allowed: lib.sources.NO_SOURCES });

test("notes: bullets become facts; bullets after 'Open questions' become questions", () => {
  const n = lib.plans.notesFrom("Intro\n- The term is 3 years [1]\n* Rent is $10 [2]\n\nOpen questions:\n- Who signed? \n- None");
  assert.deepEqual(n.facts, ["The term is 3 years [1]", "Rent is $10 [2]"]);
  assert.deepEqual(n.questions, ["Who signed?"]);
});

test("the tally counts one task's tokens and the firm total grows by the same amount", opts, async () => {
  const before = await lib.usage.usageSummary(org);
  const { tokens } = await lib.usage.inOrg(org, () => lib.usage.withTally(() => lib.usage.trackUsage({ input_tokens: FAKE_IN, output_tokens: FAKE_OUT })), owner);
  const after = await lib.usage.usageSummary(org);
  assert.equal(tokens, FAKE_IN + FAKE_OUT);
  assert.equal(after.tokens - before.tokens, FAKE_IN + FAKE_OUT);
});

test("plan first: nothing runs before approval, edits change what runs, and the answer lands in the thread", opts, async () => {
  const question = "Which contracts can be ended early, and on how much notice?";
  const chatId = await newChat(question);
  const plan = await lib.plans.createPlan(org, owner, chatId, question, draftOpts());
  assert.equal(plan.status, "draft");
  assert.ok(plan.steps.length >= FILES, "a demo plan has a few steps");
  assert.equal(plan.steps[0].action, "list");
  assert.equal((await planJobs(plan.id))[0].n, 0, "no job before approval");

  // Running a draft does nothing.
  await lib.plans.runPlanJob(org, plan.id);
  assert.equal((await lib.plans.getPlan(org, owner, plan.id)).current, 0);

  // Keep the list step and the last step; change the middle one.
  const edited = lib.plans.parseSteps([
    plan.steps[0],
    { title: "Find the termination clauses", detail: "termination notice days written" },
    plan.steps[plan.steps.length - 1],
  ]);
  const approved = await lib.plans.approvePlan(org, owner, plan.id, edited);
  assert.equal(approved.status, "queued");
  assert.equal(approved.steps.length, FILES);
  assert.equal((await planJobs(plan.id))[0].n, 1, "approval queues one job");
  await assert.rejects(() => lib.plans.approvePlan(org, owner, plan.id, null), (e: { status?: number }) => status(e, CONFLICT));
  await assert.rejects(() => lib.plans.editPlan(org, owner, plan.id, edited), (e: { status?: number }) => status(e, CONFLICT));

  await lib.plans.runPlanJob(org, plan.id);
  const done = await lib.plans.getPlan(org, owner, plan.id);
  assert.equal(done.status, "done");
  assert.deepEqual(
    done.steps.map((s) => s.status),
    ["done", "done", "done"],
  );
  assert.equal(done.steps[1].title, "Find the termination clauses", "the edited step ran");
  assert.ok(done.notes.files.length > 0, "files read are noted");
  assert.ok(done.notes.facts.length > 0, "facts are noted");
  assert.ok(done.answer_id);

  const thread = await lib.chats.getChat(org, owner, chatId);
  const roles = thread?.messages.map((m) => m.role);
  assert.deepEqual(roles, ["user", "assistant"]);
  const answer = thread?.messages[1];
  assert.ok(answer?.content.includes("What the files say"));
  assert.ok((answer?.sources.length ?? 0) > 0, "the answer keeps the sources it cites");
  assert.ok(answer?.sources.every((s) => answer.content.includes(`[${s.n}]`)), "each kept source is cited");
  const note = await lib.db.withOrg(org, (db) => db.query<{ link: string }>("SELECT link FROM notifications WHERE user_id = $1 AND kind = 'plan'", [owner]));
  assert.equal(note.rows[0]?.link, `/chat/${chatId}`, "the owner is told it is done");
});

test("stop and resume", opts, async () => {
  const chatId = await newChat("Summarize the payment terms");
  const plan = await lib.plans.createPlan(org, owner, chatId, "Summarize the payment terms", draftOpts());
  await lib.plans.approvePlan(org, owner, plan.id, null);
  const stopped = await lib.plans.stopPlan(org, owner, plan.id);
  assert.equal(stopped.status, "stopped", "a queued plan stops at once");
  await lib.plans.runPlanJob(org, plan.id);
  const still = await lib.plans.getPlan(org, owner, plan.id);
  assert.equal(still.current, 0, "a stopped plan does not run");
  await assert.rejects(() => lib.plans.stopPlan(org, owner, plan.id), (e: { status?: number }) => status(e, CONFLICT));

  const resumed = await lib.plans.resumePlan(org, owner, plan.id);
  assert.equal(resumed.status, "queued");
  await lib.plans.runPlanJob(org, plan.id);
  assert.equal((await lib.plans.getPlan(org, owner, plan.id)).status, "done");
});

test("the due diligence memo builds a table and saves a cited memo to the Vault", opts, async () => {
  const chatId = await newChat("Due diligence memo");
  const plan = await lib.plans.createDdPlan(org, owner, chatId);
  assert.equal(plan.kind, "dd_memo");
  assert.deepEqual(
    plan.steps.map((s) => s.action),
    ["list", "table", "agent", "memo"],
  );
  await lib.plans.approvePlan(org, owner, plan.id, null);
  await lib.plans.runPlanJob(org, plan.id);
  const done = await lib.plans.getPlan(org, owner, plan.id);
  assert.equal(done.status, "done", done.error ?? "");
  assert.ok(done.table_id && done.memo_id);

  const facts = await lib.db.withOrg(org, async (db) => ({
    columns: (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM review_columns WHERE table_id = $1", [done.table_id])).rows[0].n,
    cells: (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM review_cells c JOIN review_columns col ON col.id = c.column_id WHERE col.table_id = $1", [done.table_id])).rows[0].n,
    memo: (await db.query<{ filename: string; vault_id: string }>("SELECT filename, vault_id FROM documents WHERE id = $1", [done.memo_id])).rows[0],
  }));
  assert.equal(facts.columns, DD_COLUMNS);
  assert.equal(facts.cells, DD_COLUMNS * FILES, "every cell is filled");
  assert.equal(facts.memo.vault_id, vaultId);
  assert.ok(facts.memo.filename.endsWith(".docx"));

  const thread = await lib.chats.getChat(org, owner, chatId);
  const memo = thread?.messages.find((m) => m.role === "assistant");
  assert.ok(memo?.content.startsWith("# Due diligence memo"));
  assert.ok(memo?.content.includes("Saved to"));
  assert.ok((memo?.sources.length ?? 0) > 0, "the memo cites the table and the files");
});

test("another firm cannot see or run a plan", opts, async () => {
  const chatId = await newChat("Anything");
  const plan = await lib.plans.createPlan(org, owner, chatId, "Anything", draftOpts());
  await assert.rejects(() => lib.plans.getPlan(otherOrg, outsider, plan.id), (e: { status?: number }) => status(e, NOT_FOUND));
  await assert.rejects(() => lib.plans.approvePlan(otherOrg, outsider, plan.id, null), (e: { status?: number }) => status(e, NOT_FOUND));
  await assert.rejects(() => lib.plans.createPlan(otherOrg, outsider, chatId, "x", draftOpts()), (e: { status?: number }) => status(e, NOT_FOUND));
});
