// Part 0 helpers: text matching for redlines, OCR page splitting, backup dates, the job queue.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { locate, snapFind } from "../lib/textmatch";
import { needsOcr, splitOcrPages } from "../lib/ocr";
import { dumpDate, expired } from "../lib/backups";
import { monthKey } from "../lib/usage";

const FIRST_PAGE = 3;
const LAST_PAGE = 5;
const TRIES = 2;

test("locate finds plain quotes in a paragraph with curly quotes", () => {
  const para = "The \u201CCompany\u201D shall pay the Buyer\u2019s costs \u2014 in full.";
  assert.equal(locate(para, 'The "Company" shall pay'), "The \u201CCompany\u201D shall pay");
  assert.equal(locate(para, "Buyer's costs - in full"), "Buyer\u2019s costs \u2014 in full");
});

test("locate ignores extra and non-breaking spaces", () => {
  const para = "within  thirty\u00A0(30) days";
  assert.equal(locate(para, "within thirty (30) days"), "within  thirty\u00A0(30) days");
  assert.equal(locate(para, "sixty days"), null);
});

test("snapFind prefers an exact match and returns null when nothing matches", () => {
  assert.equal(snapFind(["alpha beta", "gamma"], "gamma"), "gamma");
  assert.equal(snapFind(["alpha"], "delta"), null);
});

test("needsOcr spots PDFs with almost no text", () => {
  assert.equal(needsOcr("application/pdf", ["", " ", ""]), true);
  assert.equal(needsOcr("application/pdf", ["This lease is made between Landlord and Tenant on March 1."]), false);
  assert.equal(needsOcr("text/plain", [""]), false);
});

test("splitOcrPages keeps page numbers in place", () => {
  const text = "=== Page 3 ===\nFirst page text\n=== Page 5 ===\nThird";
  assert.deepEqual(splitOcrPages(text, FIRST_PAGE, LAST_PAGE), ["First page text", "", "Third"]);
});

test("backup dump names and 30-day expiry", () => {
  assert.equal(dumpDate("whitlock-20261219.dump")?.toISOString(), "2026-12-19T00:00:00.000Z");
  assert.equal(dumpDate("notes.txt"), null);
  const now = new Date("2026-12-19T12:00:00Z");
  assert.deepEqual(expired(["backups/whitlock-20261101.dump", "backups/whitlock-20261201.dump"], now), ["backups/whitlock-20261101.dump"]);
});

test("monthKey is the first of the month", () => {
  assert.equal(monthKey(new Date("2026-12-19T23:00:00Z")), "2026-12-01");
});

const url = process.env.TEST_DATABASE_URL;
const dbOpts = { skip: !url && "TEST_DATABASE_URL is not set" };

test("jobs run once, retry on failure, and respect unique keys", dbOpts, async () => {
  const { migrate } = await import("../scripts/migrate");
  await migrate(url!);
  const { enqueue, drainJobs, registerJob, jobByKey } = await import("../lib/jobs");
  const { query } = await import("../lib/db");
  const seen: string[] = [];
  registerJob("test-ok", { run: async (job) => void seen.push(String(job.payload.n)) });
  registerJob("test-fail", {
    run: async () => {
      throw new Error("boom");
    },
  });
  await query("DELETE FROM jobs WHERE kind LIKE 'test-%'");
  const key = `test-${Date.now()}`;
  assert.ok(await enqueue("test-ok", null, { n: 1 }, { uniqueKey: key }));
  assert.equal(await enqueue("test-ok", null, { n: TRIES }, { uniqueKey: key }), null, "same key while waiting is skipped");
  await enqueue("test-fail", null, {}, { maxAttempts: TRIES });
  await drainJobs();
  assert.deepEqual(seen, ["1"]);
  assert.equal(await jobByKey(key), null, "a finished job frees its key");
  const failed = await query<{ status: string; attempts: number; error: string }>("SELECT status, attempts, error FROM jobs WHERE kind = 'test-fail'");
  assert.equal(failed[0].status, "queued", "first failure is retried later");
  assert.equal(failed[0].error, "boom");
  await query("UPDATE jobs SET run_after = now() WHERE kind = 'test-fail'");
  await drainJobs();
  const final = await query<{ status: string; attempts: number }>("SELECT status, attempts FROM jobs WHERE kind = 'test-fail'");
  assert.deepEqual(final[0], { status: "failed", attempts: TRIES });
  await query("DELETE FROM jobs WHERE kind LIKE 'test-%'");
});

test("a job left running by a stopped server is picked up again", dbOpts, async () => {
  const { enqueue, drainJobs, registerJob } = await import("../lib/jobs");
  const { query } = await import("../lib/db");
  let ran = 0;
  registerJob("test-stale", { run: async () => void (ran += 1) });
  const id = await enqueue("test-stale", null, {});
  await query("UPDATE jobs SET status = 'running', locked_at = now() - interval '1 hour', attempts = 1 WHERE id = $1", [id]);
  await drainJobs();
  assert.equal(ran, 1);
  await query("DELETE FROM jobs WHERE kind LIKE 'test-%'");
});

after(async () => {
  if (!url) return;
  const { getPool } = await import("../lib/db");
  await getPool().end();
});
