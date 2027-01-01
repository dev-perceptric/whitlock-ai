// Background jobs when a server crashes or is stopped for a deploy, and health checks that run at the same time.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const CHECKS = 8;
const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), "wl-jobs-"));
process.env.STORAGE_DIR = storageDir;
delete process.env.S3_BUCKET;
delete process.env.ANTHROPIC_API_KEY;

const org = randomUUID();
const user = randomUUID();
let lib: { db: typeof import("../lib/db"); jobs: typeof import("../lib/jobs") };

type Row = { status: string; attempts: number; error: string | null; unique_key: string | null; later: boolean };
const jobRow = async (id: string | null) => (await lib.db.query<Row>("SELECT status, attempts, error, unique_key, run_after > now() AS later FROM jobs WHERE id = $1", [id]))[0];
const cutOff = (id: string | null, attempts: number) =>
  lib.db.query("UPDATE jobs SET status = 'running', locked_at = now() - interval '1 hour', attempts = $2 WHERE id = $1", [id, attempts]);

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = { db: await import("../lib/db"), jobs: await import("../lib/jobs") };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Jobs firm')", [org]);
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'J', 'x')", [user, `${user}@example.com`]);
  await lib.db.query("DELETE FROM jobs");
});

after(async () => {
  fs.rmSync(storageDir, { recursive: true, force: true });
  if (!url) return;
  await lib.db.query("DELETE FROM jobs WHERE kind LIKE 'test-%'");
  await lib.db.query("DELETE FROM organizations WHERE id = $1", [org]);
  await lib.db.query("DELETE FROM users WHERE id = $1", [user]);
  await lib.db.getPool().end();
});

test("a job cut off on its last try is marked failed and not run again", opts, async () => {
  let ran = 0;
  const failed: string[] = [];
  lib.jobs.registerJob("test-last", { run: async () => void (ran += 1), failed: async (_job, message) => void failed.push(message) });
  const id = await lib.jobs.enqueue("test-last", null, {}, { uniqueKey: "test-last", maxAttempts: 1 });
  await cutOff(id, 1);
  await lib.jobs.drainJobs();
  assert.equal(ran, 0);
  assert.equal(failed.length, 1);
  assert.match(failed[0], /server stopped/);
  const row = await jobRow(id);
  assert.deepEqual([row.status, row.error, row.unique_key], ["failed", failed[0], null]);
  await lib.jobs.drainJobs();
  assert.equal(failed.length, 1, "the person is told once");
});

test("a repeating job cut off on its last try still has a next run", opts, async () => {
  lib.jobs.registerJob("test-repeat", { run: async () => undefined, repeat: () => ({ delayMs: 3_600_000, uniqueKey: "test-repeat" }) });
  const id = await lib.jobs.enqueue("test-repeat", null, {}, { uniqueKey: "test-repeat" });
  await cutOff(id, 3);
  await lib.jobs.drainJobs();
  assert.equal((await jobRow(id)).status, "failed");
  assert.equal((await lib.jobs.jobByKey("test-repeat"))?.status, "queued");
});

test("a workflow run whose job was cut off for the last time no longer shows as running", opts, async () => {
  await import("../lib/job-handlers");
  const run = await lib.db.withOrg(org, async (db) => {
    const w = await db.query<{ id: string }>("INSERT INTO workflows (org_id, name, steps, created_by) VALUES ($1, 'W', '[]', $2) RETURNING id", [org, user]);
    return (await db.query<{ id: string }>("INSERT INTO workflow_runs (org_id, workflow_id, status, input_label, inputs, created_by) VALUES ($1, $2, 'running', '', '{}', $3) RETURNING id", [org, w.rows[0].id, user])).rows[0].id;
  });
  await cutOff(await lib.jobs.enqueue("workflow", org, { runId: run }), 3);
  await lib.jobs.drainJobs();
  const row = await lib.db.withOrg(org, async (db) => (await db.query<{ status: string; error: string }>("SELECT status, error FROM workflow_runs WHERE id = $1", [run])).rows[0]);
  assert.equal(row.status, "failed");
  assert.match(row.error, /server stopped/);
});

test("a job that brings something up to date can be asked for again while it runs", opts, async () => {
  const ask = () => lib.jobs.enqueue("test-again", null, {}, { uniqueKey: "test-again", delayMs: 3_600_000 });
  let second: string | null = null;
  lib.jobs.registerJob("test-again", { askAgain: true, run: async () => void (second = await ask()) });
  const first = await ask();
  await lib.db.query("UPDATE jobs SET run_after = now() WHERE id = $1", [first]);
  await lib.jobs.drainJobs();
  assert.equal((await jobRow(first)).status, "done");
  assert.ok(second, "the second request was kept");
  assert.equal((await jobRow(second)).status, "queued");
});

test("health checks that run at the same time do not fail each other", opts, async () => {
  const { healthCheck } = await import("../lib/health");
  const all = await Promise.all(Array.from({ length: CHECKS }, () => healthCheck()));
  assert.deepEqual(all.map((h) => h.storage), Array.from({ length: CHECKS }, () => true));
  const { listFiles } = await import("../lib/storage");
  assert.deepEqual(await listFiles("health/"), [], "nothing is left behind");
});

test("the server gets the stop signal from Docker", () => {
  const dockerfile = fs.readFileSync("Dockerfile", "utf8");
  assert.match(dockerfile, /&& exec node server\.js/);
  assert.match(dockerfile, /ENV NEXT_MANUAL_SIG_HANDLE=true/);
});

// Last: after this, the process takes no more jobs.
test("a server that is told to stop hands its running job back without using up a try", opts, async () => {
  let started: () => void = () => undefined;
  let stop: () => void = () => undefined;
  const running = new Promise<void>((r) => (started = r));
  const failed: string[] = [];
  lib.jobs.registerJob("test-stop", {
    run: () =>
      new Promise((_, reject) => {
        stop = () => reject(new Error("connection closed"));
        started();
      }),
    failed: async (_job, message) => void failed.push(message),
  });
  const id = await lib.jobs.enqueue("test-stop", null, {}, { maxAttempts: 1 });
  const waiting = await lib.jobs.enqueue("test-stop", null, {}, { maxAttempts: 1, delayMs: 60_000 });
  const drained = lib.jobs.drainJobs();
  await running;
  await lib.jobs.handBackJobs();
  stop();
  await drained;
  const row = await jobRow(id);
  assert.deepEqual([row.status, row.attempts, row.later], ["queued", 0, true]);
  assert.deepEqual(failed, []);
  await lib.db.query("UPDATE jobs SET run_after = now() WHERE id = $1", [waiting]);
  assert.equal(await lib.jobs.drainJobs(), 0, "no new jobs are taken");
});
