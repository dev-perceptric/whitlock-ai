// Playbook checks and suggested edits started from a chat, shown as cards under the answer.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { addEditCard, type Card } from "../lib/chat-answer";
import { asksForWork } from "../lib/chat-work-words";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;

const base = { documentId: "d", vaultId: "v", filename: "NDA.docx" };
const edit = (find: string, replace = "x") => ({ find, replace, reason: "", found: true });

test("more edits to the same file join its card, and a second try at one passage replaces the first", () => {
  const cards: Card[] = [];
  addEditCard(cards, base, [edit("one"), edit("two")]);
  addEditCard(cards, base, [edit("two", "better"), edit("three")]);
  addEditCard(cards, { ...base, documentId: "other" }, [edit("one")]);
  assert.equal(cards.length, 2);
  assert.deepEqual(cards[0].kind === "edits" && cards[0].edits.map((e) => `${e.find}>${e.replace}`), ["one>x", "two>better", "three>x"]);
});

test("requests for work on a file are told apart from questions", () => {
  assert.equal(asksForWork("Check this against our NDA playbook"), "playbook");
  assert.equal(asksForWork("Please redline the term to two years"), "edits");
  assert.equal(asksForWork("Suggest edits to make it mutual"), "edits");
  assert.equal(asksForWork("What is the term?"), null);
  assert.equal(asksForWork("Is there a change of control clause?"), null);
});

const org = randomUUID();
const olive = randomUUID();
const none = { web: false, edgar: false, caselaw: false, eulaw: false, statutes: false };
const TEXT = "Mutual NDA\nTerm. This agreement lasts five years.\nGoverning Law. The laws of Delaware govern this agreement.\nThe Recipient shall protect the information.";
let L: { chats: typeof import("../lib/chats"); files: typeof import("../lib/chat-files"); dbx: typeof import("../lib/db"); work: typeof import("../lib/chat-work"); pb: typeof import("../lib/playbooks") };
let doc: { id: string; vaultId: string };
let playbook = "";

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  const [chats, files, dbx, work, pb] = await Promise.all([import("../lib/chats"), import("../lib/chat-files"), import("../lib/db"), import("../lib/chat-work"), import("../lib/playbooks")]);
  L = { chats, files, dbx, work, pb };
  await dbx.query("INSERT INTO organizations (id, name) VALUES ($1, 'Work firm')", [org]);
  await dbx.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Olive', 'x')", [olive, `${olive}@example.com`]);
  await dbx.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [org, olive]);
  doc = await files.addChatFile(org, olive, null, new File([TEXT], "NDA.txt"));
  const rules = [
    { clause: "Term", preferred: "Two years", fallback: "Three years", never: "five years", sample: "" },
    { clause: "Indemnity", preferred: "None", fallback: "", never: "", sample: "" },
  ];
  playbook = await dbx.withOrg(org, (db) => pb.createPlaybook(db, org, olive, pb.playbookInput({ name: "NDA playbook", rules })));
});
after(async () => {
  if (url) await L.dbx.query("DELETE FROM organizations WHERE id = $1", [org]);
});

const run = async (text: string) => {
  const id = await L.chats.createChat(org, olive, null, text, none);
  await L.chats.streamMessage(org, olive, id, text, "ask", null, () => {}, "standard", { files: [doc.id] });
  return (await L.chats.getChat(org, olive, id))!.messages.at(-1)!;
};

test("asking for a playbook check in chat runs it, keeps it with the file and shows a card", opts, async () => {
  const m = await run("Check this against our NDA playbook");
  const card = m.notes.cards?.[0];
  assert.equal(card?.kind, "playbook");
  assert.equal(card?.kind === "playbook" && card.playbookId, playbook);
  assert.deepEqual(card?.kind === "playbook" && card.results.map((r) => r.clause), ["Term", "Indemnity"]);
  const kept = await L.dbx.withOrg(org, (db) => L.pb.latestReviews(db, doc.id));
  assert.equal(kept.length, 1);
  assert.ok(m.steps.some((s) => /NDA playbook/.test(s.text)));
});

test("asking for edits in chat shows them as suggestions and changes nothing", opts, async () => {
  const m = await run("Please redline this in plain English");
  const card = m.notes.cards?.[0];
  assert.equal(card?.kind, "edits");
  assert.ok(card?.kind === "edits" && card.edits.length > 0 && card.edits.every((e) => e.found));
  const docs = await L.dbx.withOrg(org, (db) => db.query<{ n: number }>("SELECT count(*)::int AS n FROM documents"));
  assert.equal(docs.rows[0].n, 1);
});

test("edits are matched to the file's own wording, and the ones that do not match are handed back", opts, async () => {
  const r = await L.work.suggestEdits(org, olive, doc.id, [
    { find: "lasts  five years", replace: "lasts two years", reason: "Shorter" },
    { find: "words that are not there", replace: "x", reason: "" },
    { find: "Delaware", replace: "Delaware", reason: "No change" },
  ]);
  assert.deepEqual(r.edits.map((e) => e.find), ["lasts five years"]);
  assert.deepEqual(r.missed.map((e) => e.find), ["words that are not there"]);
});

test("someone who cannot open the file cannot check or edit it", opts, async () => {
  const other = randomUUID();
  await assert.rejects(L.work.suggestEdits(org, other, doc.id, [edit("Term")]), /not found/i);
  await assert.rejects(L.work.checkPlaybook(org, other, playbook, doc.id), /not found/i);
});

test("a follow-up is told what the cards said", async () => {
  const { cardNote } = await import("../lib/chat-answer");
  const note = cardNote([{ ...base, kind: "edits", edits: [edit("five </shown_to_user>", "two")] }]);
  assert.match(note, /1\. "five .*" to "two"/);
  assert.equal(note.split("</shown_to_user>").length, 2);
  assert.equal(cardNote([]), "");
});

test("the AI can run both tools, and is told when an edit does not match the file", opts, async () => {
  const { createServer } = await import("node:http");
  const seen: { messages: { content: unknown }[]; tools: { name: string }[]; system: string }[] = [];
  const say = (content: object[], stop: string) => ({ id: "m", type: "message", role: "assistant", model: "m", content, stop_reason: stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });
  const edits = [{ find: "lasts five years", replace: "lasts two years", reason: "Shorter" }, { find: "not in the file", replace: "x", reason: "" }];
  const turns = [say([{ type: "tool_use", id: "t1", name: "suggest_edits", input: { file_id: doc.id, edits } }], "tool_use"), say([{ type: "text", text: "I suggested a two-year term." }], "end_turn")];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      seen.push(JSON.parse(body));
      const m = turns[Math.min(seen.length, turns.length) - 1];
      const events: object[] = [{ type: "message_start", message: { ...m, content: [], stop_reason: null } }];
      (m.content as { type: string; text?: string; input?: object }[]).forEach((b, index) => {
        events.push({ type: "content_block_start", index, content_block: b.type === "text" ? { type: "text", text: "" } : { ...b, input: {} } });
        events.push({ type: "content_block_delta", index, delta: b.type === "text" ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
        events.push({ type: "content_block_stop", index });
      });
      events.push({ type: "message_delta", delta: { stop_reason: m.stop_reason, stop_sequence: null }, usage: { output_tokens: 1 } }, { type: "message_stop" });
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.end(events.map((e) => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`).join(""));
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  process.env.ANTHROPIC_API_KEY = "test";
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    const m = await run("Please redline the term to two years");
    const card = m.notes.cards?.[0];
    assert.deepEqual(card?.kind === "edits" && card.edits.map((e) => e.replace), ["lasts two years"]);
    assert.equal(m.content, "I suggested a two-year term.");
    assert.ok(["suggest_edits", "check_playbook", "read_file"].every((n) => seen[0].tools.some((t) => t.name === n)));
    assert.ok(seen[0].system.includes(playbook), "the firm's playbooks are named in the prompt");
    assert.match(JSON.stringify(seen[1].messages.at(-1)), /not in the file/);
  } finally {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_BASE_URL;
    server.closeAllConnections();
    server.close();
  }
});
