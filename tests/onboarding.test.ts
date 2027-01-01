// Onboarding: the sample Vault, the getting-started checklist, trial emails and product numbers.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const OK = 200;
const DAY_MS = 86_400_000;
const FILES = 3;
const COLUMNS = 4;
const TWO_DAYS_AGO = 2;
const EIGHT_DAYS_AGO = 8;
const TRIAL_DAYS = 14;
const SERVER_ERROR = 500;
const HALF_DAY = 0.5;
const NEAR_END = 11.5;
const JUST_ENDED = 14.5;
const LONG_ENDED = 18;

const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), "wl-ob-"));
process.env.STORAGE_DIR = storageDir;
delete process.env.S3_BUCKET;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.STRIPE_SECRET_KEY;

const org = randomUUID();
const owner = randomUUID();
const ownerEmail = `${owner}@example.com`;

type Lib = {
  db: typeof import("../lib/db");
  ob: typeof import("../lib/onboarding");
  sample: typeof import("../lib/sample-data");
  trial: typeof import("../lib/trial-emails");
  numbers: typeof import("../lib/numbers");
  audit: typeof import("../lib/audit");
};
let lib: Lib;

const sent: { to: string; subject: string; text: string }[] = [];
let failing = false;
const mailServer = http.createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on("data", (c: Buffer) => chunks.push(c));
  req.on("end", () => {
    sent.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    res.writeHead(failing ? SERVER_ERROR : OK, { "Content-Type": "application/json" }).end("{}");
  });
});
const mine = () => sent.filter((m) => m.to === ownerEmail);

before(async () => {
  if (!url) return;
  await new Promise<void>((done) => mailServer.listen(0, "127.0.0.1", done));
  process.env.RESEND_API_KEY = "test-key";
  process.env.RESEND_API_URL = `http://127.0.0.1:${(mailServer.address() as AddressInfo).port}/emails`;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    ob: await import("../lib/onboarding"),
    sample: await import("../lib/sample-data"),
    trial: await import("../lib/trial-emails"),
    numbers: await import("../lib/numbers"),
    audit: await import("../lib/audit"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Onboarding firm')", [org]);
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Olu Owner', 'x')", [owner, ownerEmail]);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner')", [org, owner]);
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = $1", [org]);
  });
  await lib.db.query("DELETE FROM users WHERE id = $1", [owner]);
  fs.rmSync(storageDir, { recursive: true, force: true });
  mailServer.close();
  await lib.db.getPool().end();
});

test("every sample quote is copied from its file", opts, () => {
  lib.sample.SAMPLE_COLUMNS.forEach((col) =>
    col.answers.forEach((a, i) => assert.ok(lib.sample.SAMPLE_FILES[i].text.includes(a.quote), `${col.label}: "${a.quote}"`)),
  );
});

test("a new firm gets a sample Vault with a filled table and a cited thread, and it does not tick the checklist", opts, async () => {
  const vaultId = await lib.ob.seedSample(org, owner);
  const facts = await lib.db.withOrg(org, async (db) => ({
    docs: (await db.query<{ status: string }>("SELECT status FROM documents WHERE vault_id = $1", [vaultId])).rows,
    cells: (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM review_cells c JOIN review_columns col ON col.id = c.column_id JOIN review_tables t ON t.id = col.table_id WHERE t.vault_id = $1", [vaultId])).rows[0].n,
    messages: (await db.query<{ role: string; sources: { documentId: string }[] }>("SELECT m.role, m.sources FROM messages m JOIN chats c ON c.id = m.chat_id WHERE c.sample ORDER BY m.created_at")).rows,
  }));
  assert.equal(facts.docs.length, FILES);
  assert.ok(facts.docs.every((d) => d.status === "ready"));
  assert.equal(facts.cells, FILES * COLUMNS, "every cell is filled");
  assert.deepEqual(facts.messages.map((m) => m.role), ["user", "assistant"], "question first, then the answer");
  assert.equal(facts.messages[1].sources.length, FILES, "the answer cites each file");

  const list = await lib.db.withOrg(org, (db) => lib.ob.checklistFor(db, org, owner));
  assert.ok(list, "the checklist shows");
  assert.equal(list.left, lib.ob.STEPS.length, "the sample counts for nothing");
  assert.equal(list.sampleVaultId, vaultId);
});

test("the checklist ticks off real work and can be hidden", opts, async () => {
  await lib.db.withOrg(org, async (db) => {
    const v = await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by) VALUES ($1, 'Real deal', $2) RETURNING id", [org, owner]);
    await db.query("INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, 'real.txt', 'text/plain', 5, 'x', 'ready')", [org, v.rows[0].id]);
    const c = await db.query<{ id: string }>("INSERT INTO chats (org_id, user_id, title) VALUES ($1, $2, 'Real question') RETURNING id", [org, owner]);
    await db.query("INSERT INTO messages (org_id, chat_id, role, content) VALUES ($1, $2, 'user', 'What is the term?')", [org, c.rows[0].id]);
  });
  const list = await lib.db.withOrg(org, (db) => lib.ob.checklistFor(db, org, owner));
  assert.equal(list?.done.upload, true);
  assert.equal(list?.done.ask, true);
  assert.equal(list?.done.workflow, false);
  assert.equal(list?.left, lib.ob.STEPS.length - TWO_DAYS_AGO);
  await lib.ob.hideChecklist(org, owner);
  assert.equal(await lib.db.withOrg(org, (db) => lib.ob.checklistFor(db, org, owner)), null);
});

test("removing the sample deletes the sample Vault and thread only", opts, async () => {
  assert.deepEqual(await lib.ob.removeSample(org, owner), { removed: 1, kept: 0 });
  const left = await lib.db.withOrg(org, async (db) => ({
    sample: (await db.query("SELECT 1 FROM vaults WHERE sample UNION ALL SELECT 1 FROM chats WHERE sample")).rows.length,
    real: (await db.query("SELECT 1 FROM vaults WHERE NOT sample UNION ALL SELECT 1 FROM chats WHERE NOT sample")).rows.length,
  }));
  assert.equal(left.sample, 0);
  assert.equal(left.real, TWO_DAYS_AGO, "the real Vault and thread stay");
});

test("removing the sample keeps the Vault and everything people added to it", opts, async () => {
  const vaultId = await lib.ob.seedSample(org, owner);
  const { ingestFile } = await import("../lib/vaults");
  const mine = await ingestFile(org, owner, vaultId, new File(["Our own client agreement."], "Client agreement.txt", { type: "text/plain" }));
  const chat = await lib.db.withOrg(org, async (db) => {
    const c = (await db.query<{ id: string }>("SELECT id FROM chats WHERE sample")).rows[0].id;
    await db.query("INSERT INTO messages (org_id, chat_id, role, content) VALUES ($1, $2, 'user', 'And the lease?')", [org, c]);
    return c;
  });
  assert.deepEqual(await lib.ob.removeSample(org, owner), { removed: 0, kept: 1 });
  const left = await lib.db.withOrg(org, async (db) => ({
    vault: (await db.query<{ sample: boolean }>("SELECT sample FROM vaults WHERE id = $1", [vaultId])).rows,
    docs: (await db.query<{ id: string; storage_key: string }>("SELECT id, storage_key FROM documents WHERE vault_id = $1", [vaultId])).rows,
    tables: (await db.query("SELECT 1 FROM review_tables WHERE vault_id = $1", [vaultId])).rows.length,
    chat: (await db.query<{ sample: boolean }>("SELECT sample FROM chats WHERE id = $1", [chat])).rows,
  }));
  assert.deepEqual(left.vault, [{ sample: false }]);
  assert.deepEqual(left.docs.map((d) => d.id), [mine.documentId]);
  assert.equal(left.tables, 0);
  assert.deepEqual(left.chat, [{ sample: false }], "a thread someone went on with stays");
  const { fileSize } = await import("../lib/storage");
  assert.ok(await fileSize(left.docs[0].storage_key), "the file itself is still there");
  await lib.db.withOrg(org, (db) => db.query("DELETE FROM vaults WHERE id = $1", [vaultId]));
  await lib.db.withOrg(org, (db) => db.query("DELETE FROM chats WHERE id = $1", [chat]));
});

test("trial emails are due on day 1, day 7, 3 days before the trial ends and when it has ended", opts, () => {
  const now = Date.now();
  const firm = (ageDays: number) => ({
    id: org,
    name: "F",
    created_at: new Date(now - ageDays * DAY_MS),
    billing_status: "trialing",
    trial_ends_at: new Date(now + (TRIAL_DAYS - ageDays) * DAY_MS),
  });
  assert.deepEqual(lib.trial.dueKinds(firm(HALF_DAY), now, true), []);
  assert.deepEqual(lib.trial.dueKinds(firm(TWO_DAYS_AGO), now, true), ["day1"]);
  assert.deepEqual(lib.trial.dueKinds(firm(EIGHT_DAYS_AGO), now, true), ["day7"]);
  assert.deepEqual(lib.trial.dueKinds(firm(NEAR_END), now, true), ["ending"]);
  assert.deepEqual(lib.trial.dueKinds(firm(NEAR_END), now, false), [], "no trial clock without billing");
  assert.deepEqual(lib.trial.dueKinds(firm(JUST_ENDED), now, true), ["ended"]);
  assert.deepEqual(lib.trial.dueKinds(firm(JUST_ENDED), now, false), []);
  assert.deepEqual(lib.trial.dueKinds(firm(LONG_ENDED), now, true), [], "no email about a trial that ended long ago");
  assert.deepEqual(lib.trial.dueKinds({ ...firm(JUST_ENDED), billing_status: "active" }, now, true), [], "none to a firm with a plan");

  const none = Object.fromEntries(lib.ob.STEPS.map((s) => [s, false])) as Record<(typeof lib.ob.STEPS)[number], boolean>;
  const day1 = lib.trial.trialEmail("day1", "Acme Law", { ...none, upload: true }, "https://app.test", 0);
  assert.ok(!day1.text.includes("Upload a file"), "done steps are left out");
  const links = day1.text.split("\n").join(" ").split(" ").map((w) => w.trim());
  assert.equal(links.filter((w) => w === "https://app.test/workflows").length, 1, "steps still to try are linked");
  const ending = lib.trial.trialEmail("ending", "Acme Law", none, "https://app.test", TWO_DAYS_AGO);
  assert.equal(ending.subject, "Your Whitlock trial ends in 2 days");
  assert.ok(ending.text.includes("/settings#billing"));
  const ended = lib.trial.trialEmail("ended", "Acme Law", none, "https://app.test", 1);
  assert.equal(ended.subject, "Your Whitlock trial has ended, and your files are safe");
  assert.ok(ended.text.includes("/settings#billing"));
});

test("each trial email goes out once, and a skipped day 1 email is not sent after day 7", opts, async () => {
  sent.length = 0;
  await lib.db.query("UPDATE organizations SET created_at = now() - make_interval(days => $2) WHERE id = $1", [org, TWO_DAYS_AGO]);
  await lib.trial.sendTrialEmails();
  assert.deepEqual(mine().map((m) => m.subject), ["Welcome to Whitlock, Onboarding firm"]);
  await lib.trial.sendTrialEmails();
  assert.equal(mine().length, 1, "not sent twice");

  await lib.db.query("DELETE FROM trial_emails WHERE org_id = $1", [org]);
  await lib.db.query("UPDATE organizations SET created_at = now() - make_interval(days => $2) WHERE id = $1", [org, EIGHT_DAYS_AGO]);
  sent.length = 0;
  await lib.trial.sendTrialEmails();
  assert.deepEqual(mine().map((m) => m.subject), ["One week with Whitlock"]);
  const kinds = await lib.db.query<{ kind: string }>("SELECT kind FROM trial_emails WHERE org_id = $1 ORDER BY kind", [org]);
  assert.deepEqual(kinds.map((k) => k.kind), ["day1", "day7"], "day 1 is marked sent too");
});

test("the trial-ended email goes out once, even with two workers, and is tried again when no one got it", opts, async () => {
  process.env.STRIPE_SECRET_KEY = "sk_test_x";
  const set = (sql: string) => lib.db.query(`UPDATE organizations SET ${sql} WHERE id = $1`, [org]);
  const wipe = () => lib.db.query("DELETE FROM trial_emails WHERE org_id = $1", [org]);
  try {
    await wipe();
    await set("created_at = now() - interval '15 days', trial_ends_at = now() - interval '1 day'");
    sent.length = 0;
    failing = true;
    await lib.trial.sendTrialEmails();
    failing = false;
    assert.equal(mine().length, 1, "tried");
    sent.length = 0;
    await Promise.all([lib.trial.sendTrialEmails(), lib.trial.sendTrialEmails()]);
    await lib.trial.sendTrialEmails();
    assert.deepEqual(mine().map((m) => m.subject), ["Your Whitlock trial has ended, and your files are safe"]);

    for (const sql of ["billing_status = 'active'", "billing_status = 'trialing', delete_after = now() + interval '30 days'", "delete_after = NULL, trial_ends_at = now() - interval '30 days'"]) {
      await wipe();
      await set(sql);
      sent.length = 0;
      await lib.trial.sendTrialEmails();
      assert.equal(mine().length, 0, sql);
    }
  } finally {
    failing = false;
    delete process.env.STRIPE_SECRET_KEY;
  }
});

test("product numbers: staff only, counts match the database, and no client text", opts, async () => {
  process.env.STAFF_EMAILS = " Team@AskWhitlock.com , ops@askwhitlock.com";
  assert.ok(lib.numbers.isStaff("team@askwhitlock.com"));
  assert.ok(!lib.numbers.isStaff(ownerEmail));
  await lib.db.withOrg(org, (db) => lib.audit.audit(db, org, owner, "review.ran", "Secret client table"));
  const n = await lib.numbers.productNumbers();
  const firms = await lib.db.query<{ n: number }>("SELECT count(*)::int AS n FROM organizations");
  assert.ok(Math.abs(n.firms - firms[0].n) <= 1, "firm count matches (other test files may add one at the same time)");
  assert.ok(n.activePeople.week >= 1);
  assert.ok(n.features.some((f) => f.feature === "review"));
  assert.ok(!n.features.some((f) => f.feature === "sample"), "the sample does not count as use");
  assert.ok(!JSON.stringify(n).includes("Secret client table"), "no client text");
});
