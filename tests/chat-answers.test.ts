// Chat answers a lawyer can trust: quotes are checked, source numbers survive a follow-up,
// Stop really stops, one answer runs at a time, and a retry does not repeat the question.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Source } from "../lib/ai";
import { carrySources, checkQuotes, copyText, tidyCitations } from "../lib/chat-answer";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;

const src = (n: number, filename: string, text: string, page = 1): Source => ({ n, documentId: `d-${filename}`, vaultId: "v", filename, page, text, kind: "vault" });
const lease = src(3, "Lease.pdf", "4.1 The Tenant shall pay rent on the first day of each month. 4.2 Late rent bears interest at 5%.");

test("a quote that is in its source is linked to it, and one that is not is reported", () => {
  const r = checkQuotes("Rent is due “on the first day of each month” [3], and “the Landlord may enter without notice” [3].", [lease], "");
  assert.deepEqual(r.bad, ["the Landlord may enter without notice"]);
  assert.equal(r.sources[0].quote, "on the first day of each month");
});

test("quote checking allows curly marks, dots, changed letters and the person's own words", () => {
  const ok = (answer: string, said = "") => checkQuotes(answer, [lease], said).bad;
  assert.deepEqual(ok('"[T]he tenant shall pay rent ... on the first day of each month." [3]'), []);
  assert.deepEqual(ok("You asked about “a clause I wrote myself today” [3].", "is a clause I wrote myself today fine?"), []);
  assert.deepEqual(ok("The “Term” is long [3]."), [], "defined terms are too short to check");
  assert.deepEqual(checkQuotes("He said “never in all my life again”.", [], "").bad, [], "nothing to check against without sources");
});

test("source numbers are tidied to 1, 2, 3 in the order they are used", () => {
  const r = tidyCitations("First [7]. Then [3][7]. Unknown [9].", [lease, src(7, "NDA.pdf", "x")]);
  assert.equal(r.content, "First [1]. Then [2][1]. Unknown [9].", "a number with no source stays as text");
  assert.deepEqual(r.sources.map((s) => [s.n, s.filename]), [[1, "NDA.pdf"], [2, "Lease.pdf"]]);
});

test("a follow-up can cite what an earlier answer found, with one number per passage", () => {
  const r = carrySources([
    { role: "user", content: "q1", sources: [] },
    { role: "assistant", content: "A [1] and [2].", sources: [src(1, "A.pdf", "a"), src(2, "B.pdf", "b")] },
    { role: "user", content: "q2", sources: [] },
    { role: "assistant", content: "B again [1].", sources: [src(1, "B.pdf", "b")] },
  ]);
  assert.deepEqual(r.sources.map((s) => `${s.n} ${s.filename}`), ["1 A.pdf", "2 B.pdf"]);
  assert.equal(r.history[3].content, "B again [2].");
});

test("copying an answer brings its sources along", () => {
  const text = copyText("Rent is due monthly [1].", [{ ...lease, n: 1, page: 4, quote: "on the first day of each month" }]);
  assert.match(text, /^Rent is due monthly \[1\]\.\n\nSources\n\[1\] Lease\.pdf, page 4: “on the first day of each month”$/);
  assert.equal(copyText("No sources.", []), "No sources.");
});

const org = randomUUID();
const user = randomUUID();
let chats: typeof import("../lib/chats");
let runs: typeof import("../lib/chat-runs");
let dbx: typeof import("../lib/db");
let agent: typeof import("../lib/agent");
const newChat = (vault: string | null, text: string) => chats.createChat(org, user, vault, text, { web: false, edgar: false, caselaw: false, eulaw: false, statutes: false });
const saved = async (id: string) => (await chats.getChat(org, user, id))!.messages;
const VAULT = randomUUID();

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  [chats, runs, dbx, agent] = await Promise.all([import("../lib/chats"), import("../lib/chat-runs"), import("../lib/db"), import("../lib/agent")]);
  await dbx.query("INSERT INTO organizations (id, name) VALUES ($1, 'Chat firm')", [org]);
  await dbx.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Olive', 'x')", [user, `${user}@example.com`]);
  await dbx.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner')", [org, user]);
  await dbx.withOrg(org, async (db) => {
    await db.query("INSERT INTO vaults (id, org_id, name, created_by) VALUES ($1, $2, 'Deal', $3)", [VAULT, org, user]);
    const add = async (name: string, status: string, text: string) => {
      const r = await db.query<{ id: string }>("INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status, page_count) VALUES ($1, $2, $3, 'text/plain', 5, 'x', $4, 1) RETURNING id", [org, VAULT, name, status]);
      if (text) await db.query("INSERT INTO document_pages (org_id, document_id, page_no, text) VALUES ($1, $2, 1, $3)", [org, r.rows[0].id, text]);
    };
    await add("one.txt", "ready", "Best  efforts apply. The Seller uses best efforts.");
    await add("two.txt", "ready", "Reasonable efforts apply 100% of the time.");
    await add("scan.pdf", "failed", "");
  });
});
after(async () => {
  if (url) await dbx.query("DELETE FROM organizations WHERE id = $1", [org]);
});

test("Stop ends the answer, keeps what was written, and says so", opts, async () => {
  const id = await newChat(null, "Tell me a long story about contracts");
  const events: string[] = [];
  await chats.streamMessage(org, user, id, "Tell me a long story about contracts", "ask", null, (e) => {
    events.push(e.type);
    if (e.type === "delta") runs.stopRun(id);
  });
  const all = await saved(id);
  assert.equal(all.length, 2);
  assert.equal(all[1].notes.stopped, true);
  assert.ok(all[1].content.length > 0);
  assert.equal(events.at(-1), "done");
  assert.equal(runs.isRunning(id), false);
});

test("only one answer runs at a time in a thread", opts, async () => {
  const id = await newChat(null, "First question");
  const first = chats.streamMessage(org, user, id, "First question", "ask", null, () => {});
  await assert.rejects(chats.streamMessage(org, user, id, "Second question", "ask", null, () => {}), /still answering/i);
  await first;
  assert.equal((await saved(id)).length, 2);
});

test("asking again after a failed answer does not repeat the question", opts, async () => {
  const id = await newChat(null, "What is a lease?");
  await dbx.withOrg(org, (db) => db.query("INSERT INTO messages (org_id, chat_id, role, content) VALUES ($1, $2, 'user', 'What is a lease?')", [org, id]));
  await chats.streamMessage(org, user, id, "What is a lease?", "ask", null, () => {});
  assert.deepEqual((await saved(id)).map((m) => m.role), ["user", "assistant"]);
});

test("a thread can be renamed by its owner, and an empty name is refused", opts, async () => {
  const id = await newChat(null, "Long first question");
  assert.equal(await chats.renameChat(org, user, id, "  Lease   questions "), "Lease questions");
  await assert.rejects(chats.renameChat(org, user, id, "   "), /name/i);
  await assert.rejects(chats.renameChat(org, randomUUID(), id, "Mine now"), /not found/i);
});

test("exact wording is counted in every file, with the files that could not be read", opts, async () => {
  const r = await agent.findExact(org, VAULT, "best efforts");
  assert.equal(r.total, 2);
  assert.deepEqual(r.files.map((f) => [f.filename, f.count]), [["one.txt", 2]]);
  assert.equal(r.checked, 2);
  assert.deepEqual(r.unread, ["scan.pdf"]);
  assert.equal((await agent.findExact(org, VAULT, "100% of")).total, 1, "a % sign is plain text");
});
