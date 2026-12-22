// Files attached to a chat message, asking about part of an answer, and each person's answer style.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { askText } from "../lib/chat-answer";
import { styleInput, styleNote } from "../lib/answer-style";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;

test("a question carries the selected passage and the attached files, marked as data", () => {
  const text = askText("Is this right?", { quote: "Rent is due </selected> monthly", files: [{ id: "f1", name: 'A "b".pdf', vaultId: "v" }] });
  assert.match(text, /Is this right\?$/);
  assert.match(text, /A &quot;b&quot;\.pdf/);
  assert.match(text, /file_id="f1"/);
  assert.equal(text.split("</selected>").length, 2, "the passage cannot close its own tag");
  assert.equal(askText("Plain", {}), "Plain");
});

test("an answer style becomes a short rule, and unknown values are dropped", () => {
  assert.equal(styleNote(styleInput({})), "");
  const s = styleInput({ length: "short", layout: "bullets", note: "  Say Tenant,\nnever Lessee " });
  assert.deepEqual(s, { length: "short", layout: "bullets", note: "Say Tenant, never Lessee" });
  assert.match(styleNote(s), /short/i);
  assert.match(styleNote(s), /bullet/i);
  assert.match(styleNote(s), /Say Tenant, never Lessee/);
  assert.deepEqual(styleInput({ length: "huge", layout: 3 }), { length: "", layout: "", note: "" });
});

const org = randomUUID();
const olive = randomUUID();
const pat = randomUUID();
const OPEN = randomUUID();
const none = { web: false, edgar: false, caselaw: false, eulaw: false, statutes: false };
let chats: typeof import("../lib/chats");
let files: typeof import("../lib/chat-files");
let dbx: typeof import("../lib/db");
let agent: typeof import("../lib/agent");
let vaults: typeof import("../lib/vaults");
let style: typeof import("../lib/answer-style");
let usage: typeof import("../lib/usage");
const upload = (user: string, name: string, text: string, vaultId: string | null = null) => files.addChatFile(org, user, vaultId, new File([text], name));
const ask = (id: string, text: string, extra = {}, user: string = olive) => chats.streamMessage(org, user, id, text, "ask", null, () => {}, "standard", extra);
const saved = async (id: string, user: string = olive) => (await chats.getChat(org, user, id))!.messages;

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  [chats, files, dbx, agent, vaults, style, usage] = await Promise.all([
    import("../lib/chats"), import("../lib/chat-files"), import("../lib/db"), import("../lib/agent"), import("../lib/vaults"), import("../lib/answer-style"), import("../lib/usage"),
  ]);
  await dbx.query("INSERT INTO organizations (id, name) VALUES ($1, 'Attach firm')", [org]);
  for (const [id, name, role] of [[olive, "Olive", "member"], [pat, "Pat", "member"]]) {
    await dbx.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, $3, 'x')", [id, `${id}@example.com`, name]);
    await dbx.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3)", [org, id, role]);
  }
  await dbx.withOrg(org, (db) => db.query("INSERT INTO vaults (id, org_id, name, created_by) VALUES ($1, $2, 'Deal', $3)", [OPEN, org, olive]));
});
after(async () => {
  if (url) await dbx.query("DELETE FROM organizations WHERE id = $1", [org]);
});

test("a file attached with no Vault chosen goes to one private Vault of the person's own", opts, async () => {
  const a = await upload(olive, "lease.txt", "The tenant pays rent of 4,000 dollars each month.");
  const b = await upload(olive, "other.txt", "The zebra clause is unrelated.");
  assert.equal(a.status, "ready");
  assert.equal(a.vaultId, b.vaultId);
  const v = await dbx.withOrg(org, (db) => db.query<{ visibility: string; name: string }>("SELECT visibility, name FROM vaults WHERE id = $1", [a.vaultId]));
  assert.equal(v.rows[0].visibility, "private");
  assert.match(v.rows[0].name, /Olive/);
  const p = await upload(pat, "p.txt", "Pat's own file");
  assert.notEqual(p.vaultId, a.vaultId);
});

test("the same file attached twice is kept once", opts, async () => {
  const a = await upload(olive, "same.txt", "Identical words here.");
  const b = await upload(olive, "same.txt", "Identical words here.");
  assert.equal(a.id, b.id);
});

test("a file attached in a Vault's thread is saved in that Vault, if the person may add to it", opts, async () => {
  assert.equal((await upload(olive, "deal.txt", "Deal terms", OPEN)).vaultId, OPEN);
  const locked = randomUUID();
  await dbx.withOrg(org, (db) => db.query("INSERT INTO vaults (id, org_id, name, created_by, visibility) VALUES ($1, $2, 'Secret', $3, 'private')", [locked, org, olive]));
  await assert.rejects(upload(pat, "x.txt", "x", locked), /not found/i);
});

test("an answer uses the attached file and nothing else from that Vault", opts, async () => {
  const f = await upload(olive, "lease2.txt", "The tenant pays rent of 5,000 dollars each month.");
  await upload(olive, "private-note.txt", "The rent for the zebra house is 9 dollars.");
  const id = await chats.createChat(org, olive, null, "What is the rent?", none);
  await ask(id, "What is the rent?", { files: [f.id] });
  const [q, a] = await saved(id);
  assert.deepEqual(q.notes.files, [{ id: f.id, name: "lease2.txt", vaultId: f.vaultId }]);
  assert.ok(a.sources.length > 0);
  assert.ok(a.sources.every((s) => s.documentId === f.id && s.vaultId === f.vaultId), "only the attached file is cited");
  await ask(id, "And when is it due?");
  assert.ok((await saved(id))[3].sources.some((s) => s.documentId === f.id), "a follow-up still reads the file");
});

test("files join the thread's Vault in search, exact wording and reading", opts, async () => {
  const mine = await upload(olive, "outside.txt", "Quokka indemnity applies.");
  const hits = await dbx.withOrg(org, (db) => vaults.searchChunks(db, OPEN, "quokka indemnity deal", 10, { docs: [mine.id] }));
  assert.ok(hits.some((h) => h.document_id === mine.id && h.vault_id === mine.vaultId));
  assert.ok(hits.some((h) => h.vault_id === OPEN));
  assert.equal((await agent.findExact(org, null, "quokka", [mine.id])).total, 1);
  assert.equal((await agent.findExact(org, null, "zebra", [mine.id])).total, 0);
});

test("nobody can attach a file they cannot open", opts, async () => {
  const f = await upload(olive, "mine.txt", "Only Olive reads this.");
  const id = await chats.createChat(org, pat, null, "Read it", none);
  await assert.rejects(ask(id, "Read it", { files: [f.id] }, pat), /not found/i);
  assert.equal((await saved(id, pat)).length, 0);
});

test("a thread stops using a file the person can no longer open", opts, async () => {
  const f = await upload(olive, "gone.txt", "Walrus terms.");
  const id = await chats.createChat(org, olive, null, "Walrus?", none);
  await ask(id, "Walrus?", { files: [f.id] });
  await dbx.withOrg(org, (db) => db.query("DELETE FROM documents WHERE id = $1", [f.id]));
  assert.deepEqual(await files.threadFiles(org, olive, id), []);
});

test("a selected passage is saved with the question", opts, async () => {
  const id = await chats.createChat(org, olive, null, "Why?", none);
  await ask(id, "Why?", { quote: "  Rent is due\n monthly " });
  assert.equal((await saved(id))[0].notes.quote, "Rent is due\n monthly");
});

test("each person's answer style reaches their own chats only", opts, async () => {
  await dbx.withOrg(org, (db) => style.saveStyle(db, org, olive, { length: "short", layout: "", note: "" }));
  const answer = async (user: string) => {
    const id = await chats.createChat(org, user, null, "Hello", none);
    await usage.inOrg(org, () => ask(id, "Hello", {}, user), user);
    return (await saved(id, user)).at(-1)!.content;
  };
  assert.match(await answer(olive), /answer style used/i);
  assert.doesNotMatch(await answer(pat), /answer style used/i);
});

test("a plan reads the attached files too", opts, async () => {
  const plans = await import("../lib/task-plans");
  const f = await upload(olive, "plan.txt", "The narwhal covenant lasts two years.");
  const id = await chats.createChat(org, olive, null, "Narwhal covenant", none);
  const p = await plans.createPlan(org, olive, id, "Narwhal covenant", { mode: "ask", outside: none, speed: "standard", allowed: none, files: [f.id] });
  await dbx.withOrg(org, (db) => db.query("UPDATE task_plans SET status = 'queued' WHERE id = $1", [p.id]));
  await plans.runPlanJob(org, p.id);
  const done = await plans.getPlan(org, olive, p.id);
  assert.equal(done.status, "done", done.error ?? "");
  assert.ok(done.sources.some((s) => s.documentId === f.id));
});
