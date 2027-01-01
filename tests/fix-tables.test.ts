import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

// Review tables, checklists and workflow runs against a stand-in for the AI, so each test can
// change something while the AI is still reading.
// Run with a throwaway database: TEST_DATABASE_URL=postgres://... npm test

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
const POOL = 2;
process.env.DATABASE_POOL_SIZE = String(POOL);

const org = randomUUID();
const [ann, ben] = [randomUUID(), randomUUID()];
const ids: Record<string, string> = {};

type Ask = { prompt: string; table: boolean; checklist: boolean };
type Reply = { stop?: string; status?: number; json?: unknown };
/** What the stand-in AI answers, and something to do before it does. */
let reply: (a: Ask) => Reply | Promise<Reply> = () => ({});
let asks: Ask[] = [];

const ai = http.createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const body = JSON.parse(Buffer.concat(chunks).toString());
  const content = body.messages[0].content;
  const prompt = typeof content === "string" ? content : content.map((c: { text: string }) => c.text).join("\n");
  const ask = { prompt, table: JSON.stringify(body.system).includes("review table"), checklist: JSON.stringify(body.system).includes("closing checklists") };
  asks.push(ask);
  const r = await reply(ask);
  const question = /Question: (.*)/.exec(prompt)?.[1] ?? "";
  const json = r.json ?? { found: true, answer: `Answer to ${question}`, quote: "", page: 1 };
  const text = ask.table || ask.checklist ? JSON.stringify(json) : "Step output";
  res.writeHead(r.status ?? 200, { "content-type": "application/json" });
  const message = { id: "m", type: "message", role: "assistant", model: "x", content: r.stop ? [] : [{ type: "text", text }], stop_reason: r.stop ?? "end_turn", usage: { input_tokens: 1, output_tokens: 1 } };
  res.end(JSON.stringify(r.status ? { type: "error", error: { type: "authentication_error", message: "bad key" } } : message));
});

const lib = {} as {
  db: typeof import("../lib/db");
  review: typeof import("../lib/review");
  columns: typeof import("../lib/review-columns");
  team: typeof import("../lib/review-team");
  checklist: typeof import("../lib/checklist");
  wf: typeof import("../lib/workflows");
  jobs: typeof import("../lib/jobs");
  usage: typeof import("../lib/usage");
  notes: typeof import("../lib/notifications");
};
const opts = { skip: url ? false : "TEST_DATABASE_URL is not set", timeout: 60_000 };

const sql = <T extends object = Record<string, unknown>>(text: string, args: unknown[] = []) => lib.db.withOrg(org, async (db) => (await db.query(text, args)).rows as T[]);
const one = async (text: string, args: unknown[] = []) => (await sql<{ id: string }>(text, args))[0].id;
const inFirm = <T>(fn: () => Promise<T>) => lib.usage.inOrg(org, fn, ann);

async function file(name: string, pages: string[], vault = ids.vault) {
  const id = await one(
    "INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status, page_count) VALUES ($1, $2, $3, 'text/plain', 5, 'x', 'ready', $4) RETURNING id",
    [org, vault, name, pages.length],
  );
  await sql("INSERT INTO document_pages (org_id, document_id, page_no, text) SELECT $1, $2, n, t FROM unnest($3::text[]) WITH ORDINALITY AS x(t, n)", [org, id, pages]);
  return id;
}

async function table(questions: string[]) {
  const id = await one("INSERT INTO review_tables (org_id, vault_id, name, created_by) VALUES ($1, $2, 'T', $3) RETURNING id", [org, ids.vault, ann]);
  const columns = await lib.db.withOrg(org, (db) => lib.columns.addColumns(db, org, id, questions.map((q, i) => ({ label: `C${i}`, question: q, kind: "text" as const })), 0));
  return { id, columns };
}
const cells = (column: string) => sql<{ document_id: string; status: string; answer: string; stale: boolean; quote: string; page_no: number | null; note: string }>("SELECT * FROM review_cells WHERE column_id = $1", [column]);

/** Do something once, while the AI is reading. */
function whileReading(fn: () => Promise<unknown>) {
  let done: Promise<unknown> | null = null;
  reply = async () => {
    await (done ??= fn());
    return {};
  };
}

before(async () => {
  if (!url) return;
  await new Promise<void>((ready) => ai.listen(0, "127.0.0.1", ready));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(ai.address() as AddressInfo).port}`;
  process.env.ANTHROPIC_API_KEY = "test";
  lib.db = await import("../lib/db");
  lib.review = await import("../lib/review");
  lib.columns = await import("../lib/review-columns");
  lib.team = await import("../lib/review-team");
  lib.checklist = await import("../lib/checklist");
  lib.wf = await import("../lib/workflows");
  lib.jobs = await import("../lib/jobs");
  lib.usage = await import("../lib/usage");
  lib.notes = await import("../lib/notifications");
  await import("../lib/job-handlers");
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Fix Tables LLP')", [org]);
  for (const [id, name] of [[ann, "Ann"], [ben, "Ben"]]) {
    await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, $3, 'x')", [id, `${id}@example.com`, name]);
    await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [org, id]);
  }
  ids.matter = await one("INSERT INTO matters (org_id, name, created_by) VALUES ($1, 'M', $2) RETURNING id", [org, ann]);
  ids.vault = await one("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'V', $2, 'firm', $3) RETURNING id", [org, ann, ids.matter]);
  ids.a = await file("a.txt", ["First file, governed by New York law."]);
  ids.b = await file("b.txt", ["Second file, governed by Ohio law."]);
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = $1", [org]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[ann, ben]]);
  await lib.db.getPool().end();
  ai.close();
});

test("a question changed during a fill ends with answers to the new question", opts, async () => {
  const t = await table(["Old?"]);
  whileReading(() => lib.db.withOrg(org, (db) => lib.columns.updateColumn(db, org, ann, t.columns[0], { label: "C0", question: "New?", kind: "text" })));
  await inFirm(() => lib.review.runReviewJob(org, ann, t.id));
  const got = await cells(t.columns[0]);
  assert.equal(got.length, 2);
  assert.ok(got.every((c) => c.answer === "Answer to New?" && !c.stale), JSON.stringify(got));
});

test("a file replaced during a fill is not answered from its old text", opts, async () => {
  const t = await table(["Law?"]);
  whileReading(() => sql("UPDATE documents SET version = version + 1, status = 'processing' WHERE id = $1", [ids.a]));
  await inFirm(() => lib.review.runReviewJob(org, ann, t.id));
  assert.deepEqual((await cells(t.columns[0])).map((c) => c.document_id), [ids.b], "no answer from the old version is saved");
  await sql("UPDATE documents SET status = 'ready' WHERE id = $1", [ids.a]);
  await inFirm(() => lib.review.runReviewJob(org, ann, t.id));
  assert.equal((await cells(t.columns[0])).length, 2, "the next fill reads the new version");
});

test("one cell read again while its question changes answers the new question", opts, async () => {
  const t = await table(["Old?"]);
  reply = () => ({});
  await inFirm(() => lib.review.runReviewJob(org, ann, t.id));
  whileReading(() => lib.db.withOrg(org, (db) => lib.columns.updateColumn(db, org, ann, t.columns[0], { label: "C0", question: "New?", kind: "text" })));
  await inFirm(() => lib.review.rerunCell(org, ann, t.id, { columnId: t.columns[0], documentId: ids.a, edited: "" }));
  const got = await cells(t.columns[0]);
  assert.equal(got.find((c) => c.document_id === ids.a)?.answer, "Answer to New?");
  assert.equal(got.find((c) => c.document_id === ids.b)?.stale, true);
});

test("deleting a column during a fill leaves the other columns to finish", opts, async () => {
  const t = await table(["One?", "Two?", "Three?"]);
  whileReading(() => sql("DELETE FROM review_columns WHERE id = $1", [t.columns[1]]));
  await inFirm(() => lib.review.runReviewJob(org, ann, t.id));
  assert.equal((await cells(t.columns[0])).length + (await cells(t.columns[2])).length, 4);
});

test("a file the AI declines marks its own cell, and the rest are filled", opts, async () => {
  const t = await table(["One?", "Two?"]);
  reply = (a) => (a.prompt.includes("First file") ? { stop: "refusal" } : {});
  await inFirm(() => lib.review.runReviewJob(org, ann, t.id));
  const got = [...(await cells(t.columns[0])), ...(await cells(t.columns[1]))];
  assert.ok(got.filter((c) => c.document_id === ids.a).every((c) => c.status === "error" && c.note.includes("declined")));
  assert.equal(got.filter((c) => c.document_id === ids.b && c.status === "done").length, 2);
  reply = () => ({ status: 401 });
  await assert.rejects(inFirm(() => lib.review.runReviewJob(org, ann, t.id)), (e: Error) => e.message.includes("key is not valid"), "a service fault still stops the fill");
});

test("a quote with no page is found in the file, or flagged", opts, async () => {
  const t = await table(["Law?"]);
  reply = (a) => ({ json: { found: true, answer: "x", quote: a.prompt.includes("First file") ? "governed by New York law" : "Made up words.", page: 0 } });
  await inFirm(() => lib.review.runReviewJob(org, ann, t.id));
  const got = await cells(t.columns[0]);
  assert.equal(got.find((c) => c.document_id === ids.a)?.page_no, 1);
  assert.equal(got.find((c) => c.document_id === ids.a)?.note, "");
  assert.ok(got.find((c) => c.document_id === ids.b)?.note.includes("please verify"));
});

test("a long playbook question does not stop a rename", opts, async () => {
  const long = "Our position. ".repeat(100).trim();
  const t = await table([long]);
  await lib.db.withOrg(org, (db) => lib.columns.updateColumn(db, org, ann, t.columns[0], { label: "Cap", question: long, kind: "text" }));
  assert.equal((await sql<{ label: string }>("SELECT label FROM review_columns WHERE id = $1", [t.columns[0]]))[0].label, "Cap");
  await assert.rejects(lib.db.withOrg(org, (db) => lib.columns.updateColumn(db, org, ann, t.columns[0], { label: "Cap", question: `${long} and more`, kind: "text" })));
});

test("the whole of a long agreement is read for its checklist", opts, async () => {
  const filler = "The parties agree to the general terms of this section.\n".repeat(60);
  const pages = Array.from({ length: 80 }, (_, i) => `${filler}Section 9.${i + 1} Seller shall deliver Exhibit ${i + 1}.`);
  assert.ok(pages.join("\n").length > 250_000);
  asks = [];
  // The stand-in lists the deliveries it can see in the text it was given.
  reply = (a) => ({ json: { items: Array.from(a.prompt.matchAll(/Section (9\.\d+) (Seller shall deliver Exhibit \d+)\./g), (m) => ({ item: m[2], kind: "document", party: "Seller", section: m[1], quote: m[0] })) } });
  const items = await inFirm(() => lib.checklist.findItems("spa.txt", pages));
  assert.ok(asks.length > 1);
  assert.deepEqual(items.map((i) => i.section), pages.map((_, i) => `9.${i + 1}`), "every delivery is listed once, in order");
});

test("more checklists than database connections can be built at once", opts, async () => {
  reply = async () => {
    await new Promise((r) => setTimeout(r, 200));
    return { json: { items: [{ item: "Officer's certificate", kind: "document", party: "Seller", section: "7.1", quote: "First file" }] } };
  };
  const built = await Promise.all(Array.from({ length: POOL * 2 }, () => inFirm(() => lib.checklist.buildChecklist(org, ann, ids.a))));
  assert.equal(new Set(built).size, POOL * 2);
});

const workflow = (owner: string, steps = [{ title: "Read", prompt: "{{input}}" }]) =>
  one("INSERT INTO workflows (org_id, name, steps, created_by) VALUES ($1, 'W', $2, $3) RETURNING id", [org, JSON.stringify(steps), owner]);
const wall = (matter: string, user: string) => sql("INSERT INTO walls (org_id, matter_id, user_id) VALUES ($1, $2, $3)", [org, matter, user]);

test("a run belongs to the matter its file is filed under", opts, async () => {
  reply = () => ({});
  const loose = await one("INSERT INTO vaults (org_id, name, created_by, visibility) VALUES ($1, 'Loose', $2, 'firm') RETURNING id", [org, ann]);
  const doc = await file("loose.txt", ["Some text"], loose);
  const w = await workflow(ann);
  const filed = await lib.wf.startRun(org, ben, w, { input: { documentId: ids.a } });
  const later = await lib.wf.startRun(org, ben, w, { input: { documentId: doc } });
  await lib.jobs.drainJobs();
  assert.equal((await lib.wf.getRun(org, ben, filed))?.matter_id, ids.matter);
  assert.equal((await lib.wf.getRun(org, ben, later))?.matter_id, null);
  await sql("UPDATE vaults SET matter_id = $2 WHERE id = $1", [loose, ids.matter]);
  await wall(ids.matter, ben);
  assert.equal(await lib.wf.getRun(org, ben, filed), null);
  assert.equal(await lib.wf.getRun(org, ben, later), null, "the file's matter today counts too");
  await sql("UPDATE vaults SET matter_id = NULL WHERE id = $1", [loose]);
  assert.ok(await lib.wf.getRun(org, ben, later));
  await sql("DELETE FROM walls WHERE user_id = $1", [ben]);
});

test("a run on files from two matters follows both, even after a file is deleted", opts, async () => {
  const second = await one("INSERT INTO matters (org_id, name, created_by) VALUES ($1, 'M2', $2) RETURNING id", [org, ann]);
  const vault = await one("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'V2', $2, 'firm', $3) RETURNING id", [org, ann, second]);
  const doc = await file("other.txt", ["Other text"], vault);
  const w = await one("INSERT INTO workflows (org_id, name, steps, inputs, created_by) VALUES ($1, 'W2', $2, $3, $4) RETURNING id", [
    org,
    JSON.stringify([{ title: "Compare", prompt: "{{files}}" }]),
    JSON.stringify([{ key: "files", label: "Files", type: "files" }]),
    ann,
  ]);
  const run = await lib.wf.startRun(org, ben, w, { files: { documentIds: [ids.a, doc] } }, ids.matter);
  await lib.jobs.drainJobs();
  await sql("DELETE FROM documents WHERE id = $1", [doc]);
  assert.ok(await lib.wf.getRun(org, ben, run));
  await wall(second, ben);
  assert.equal(await lib.wf.getRun(org, ben, run), null);
  await sql("DELETE FROM walls WHERE user_id = $1", [ben]);
  await sql("UPDATE matters SET hold = true WHERE id = $1", [second]);
  await assert.rejects(sql("DELETE FROM workflow_runs WHERE id = $1", [run]), (e: Error) => e.message.includes("legal hold"));
  await sql("UPDATE matters SET hold = false WHERE id = $1", [second]);
});

test("a run keeps the steps it started with, and counts for the person who ran it", opts, async () => {
  reply = () => ({});
  const before = (await sql<{ calls: number }>("SELECT calls FROM ai_usage_users WHERE user_id = $1", [ben]))[0]?.calls ?? 0;
  const w = await workflow(ann);
  const run = await lib.wf.startRun(org, ben, w, { input: { text: "Hello" } });
  await sql("UPDATE workflows SET steps = $2 WHERE id = $1", [w, JSON.stringify([{ title: "New 1", prompt: "x" }, { title: "New 2", prompt: "y" }])]);
  await lib.jobs.drainJobs();
  const got = await lib.wf.getRun(org, ben, run);
  assert.deepEqual(got?.steps.map((s) => s.title), ["Read"]);
  assert.deepEqual(got?.outputs.map((o) => o.title), ["Read"]);
  assert.equal((await sql<{ calls: number }>("SELECT calls FROM ai_usage_users WHERE user_id = $1", [ben]))[0].calls, before + 1);
});

test("deleting a workflow keeps the runs other people made", opts, async () => {
  reply = () => ({});
  const w = await workflow(ann);
  const run = await lib.wf.startRun(org, ben, w, { input: { text: "Hello" } });
  await lib.jobs.drainJobs();
  await lib.db.withOrg(org, (db) => lib.wf.removeWorkflow(db, ann, "member", w));
  const kept = await lib.wf.getRun(org, ben, run);
  assert.equal(kept?.outputs.length, 1);
  assert.equal(kept?.deleted, true);
  assert.equal(await lib.wf.getWorkflow(org, w), null, "it can't be opened or run");
  await assert.rejects(lib.wf.startRun(org, ben, w, { input: { text: "Hello" } }));
  const own = await workflow(ann);
  await lib.wf.startRun(org, ann, own, { input: { text: "Hello" } });
  await lib.jobs.drainJobs();
  await lib.db.withOrg(org, (db) => lib.wf.removeWorkflow(db, ann, "member", own));
  assert.equal((await sql("SELECT 1 FROM workflows WHERE id = $1", [own])).length, 0, "with no one else's runs it is deleted");
});

test("the sidebar counts only rows in Vaults the person can see", opts, async () => {
  const t = await table(["One?"]);
  await sql("INSERT INTO review_assignments (org_id, table_id, document_id, user_id, assigned_by) VALUES ($1, $2, $3, $4, $5)", [org, t.id, ids.a, ben, ann]);
  const count = () => lib.db.withOrg(org, (db) => lib.team.reviewWaiting(db, ben));
  assert.equal(await count(), 1);
  await wall(ids.matter, ben);
  assert.equal(await count(), 0);
  await sql("DELETE FROM walls WHERE user_id = $1", [ben]);
});

test("notice emails are sent after the change is saved, and not when it fails", opts, async () => {
  const sent: string[] = [];
  let saved = false;
  const real = globalThis.fetch;
  process.env.RESEND_API_KEY = "test";
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent.push(`${JSON.parse(String(init.body)).subject} ${saved ? "after" : "before"}`);
    return new Response("{}");
  }) as typeof fetch;
  const note = (title: string) => ({ kind: "mention", title, body: "", link: "/x" });
  try {
    await lib.db.withOrg(org, async (db) => {
      await lib.notes.notify(db, org, [ben], note("Kept"), "http://localhost");
      saved = true;
    });
    await assert.rejects(
      lib.db.withOrg(org, async (db) => {
        await lib.notes.notify(db, org, [ben], note("Lost"), "http://localhost");
        throw new Error("stop");
      }),
    );
  } finally {
    globalThis.fetch = real;
    delete process.env.RESEND_API_KEY;
  }
  assert.deepEqual(sent, ["Kept after"]);
});
