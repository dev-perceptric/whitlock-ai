// Editing a draft in the document panel: nothing is lost between Markdown and the editor, the original
// answer is kept, only the thread's owner can edit, and guests see the version that was shared.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { draftTitle, toDoc, toMarkdown } from "../lib/draft-doc";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;
const NOT_FOUND = 404;

const DRAFT = `# MUTUAL NDA

This Agreement is made by **Harborline** and _Corvane_ [1][2].
(a) first part;
(b) second part; and
1) third part.

## 1. Term

3. Item three has **bold with _both_ inside**.
4. Item four, see \`Exhibit A\`.

- One bullet
- Another

> A quoted line
> and a second

| Year | Fee |
|---|---|
| 1 | $480,000 |
| **Total** |  |

---

By: ____________________
Snake_case_name and 5 * 3 stay as they are.`;

test("a draft comes back from the editor just as it went in", () => {
  assert.equal(toMarkdown(toDoc(DRAFT)), DRAFT);
});

test("list numbers are kept, even across blank lines or out of order", () => {
  assert.equal(toMarkdown(toDoc("1. a\n\n2. b\n\n3. c")), "1. a\n2. b\n3. c");
  assert.equal(toMarkdown(toDoc("1. a\n2. b\n\nText\n\n3. c\n7. d")), "1. a\n2. b\n\nText\n\n3. c\n\n7. d");
});

test("odd Markdown keeps every word, and a second pass changes nothing", () => {
  for (const text of ["", "   ", "**", "* * *", "a ** b", "| a | b", "| lone row |\n| second |", "#nope", "1.5 percent", "- a\n  - nested\n- b", "***both***", "* item *with* stars", "_a_ _b_", "__Name__", "| a | b |\n|---|---|\n| 1 |\n| 1 | 2 | 3 |"]) {
    const once = toMarkdown(toDoc(text));
    const words = (s: string) => s.replaceAll("_", " ").split(" ").join("\n").split("\n").map((w) => w.replaceAll("*", "").replaceAll("|", "")).filter((w) => w && !w.includes("--") && w !== "-");
    assert.deepEqual(words(once), words(text), text);
    assert.equal(toMarkdown(toDoc(once)), once, text);
  }
});

test("typing in the editor gives clean Markdown", () => {
  const t = (text: string, ...marks: string[]) => ({ type: "text", text, marks: marks.map((type) => ({ type })) });
  const p = (...content: object[]) => ({ type: "paragraph", content }) as never;
  assert.equal(toMarkdown({ type: "doc", content: [p(t("The "), t("Fee ", "bold"), t("is due", "italic", "bold"), t(" now "), t(" ", "bold"))] }), "The **Fee _is due_** now");
  assert.equal(toMarkdown({ type: "doc", content: [p(), p(t("x")), p()] }), "x", "empty lines are dropped");
  const cell = { type: "tableCell", content: [p(t("a|b")), p(t("c"))] } as never;
  assert.equal(toMarkdown({ type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [cell] }] }] }), "| a¦b c |\n|---|");
});

test("the file is named after the first heading", () => {
  assert.equal(draftTitle(DRAFT, "Thread"), "MUTUAL NDA");
  assert.equal(draftTitle("No heading", "Thread"), "Thread");
});

const org = randomUUID();
const [owner, colleague] = [randomUUID(), randomUUID()];
const ids = { chat: "", answer: "", question: "", matter: "", space: "" };
let lib: { chats: typeof import("../lib/chats"); db: typeof import("../lib/db"); spaces: typeof import("../lib/spaces") };

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  const [chats, db, spaces] = await Promise.all([import("../lib/chats"), import("../lib/db"), import("../lib/spaces")]);
  lib = { chats, db, spaces };
  await db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Edit firm')", [org]);
  for (const id of [owner, colleague]) {
    await db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Person', 'x')", [id, `${id}@example.com`]);
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner')", [org, id]);
  }
  await db.withOrg(org, async (c) => {
    const one = async (sql: string, params: unknown[]) => (await c.query<{ id: string }>(sql, params)).rows[0].id;
    ids.matter = await one("INSERT INTO matters (org_id, name) VALUES ($1, 'Harbor') RETURNING id", [org]);
    ids.chat = await one("INSERT INTO chats (org_id, user_id, matter_id, title, shared) VALUES ($1, $2, $3, 'Notice', true) RETURNING id", [org, owner, ids.matter]);
    ids.question = await one("INSERT INTO messages (org_id, chat_id, role, content) VALUES ($1, $2, 'user', 'Draft it') RETURNING id", [org, ids.chat]);
    ids.answer = await one("INSERT INTO messages (org_id, chat_id, role, content, mode) VALUES ($1, $2, 'assistant', '# Original', 'draft') RETURNING id", [org, ids.chat]);
    ids.space = await one("INSERT INTO spaces (org_id, matter_id, name) VALUES ($1, $2, 'Room') RETURNING id", [org, ids.matter]);
  });
});

after(async () => {
  if (!url) return;
  await lib.db.query("DELETE FROM organizations WHERE id = $1", [org]);
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[owner, colleague]]);
  await lib.db.getPool().end();
});

const answer = async (user = owner) => (await lib.chats.getSharedChat(org, user, ids.chat))!.messages.find((m) => m.id === ids.answer)!;

test("an edit is saved next to the original, and only the owner can make one", opts, async () => {
  await lib.chats.saveDraft(org, owner, ids.chat, ids.answer, "# Mine");
  const m = await answer(colleague);
  assert.deepEqual([m.content, m.edited], ["# Original", "# Mine"]);
  const refused = (e: { status: number }) => e.status === NOT_FOUND;
  await assert.rejects(lib.chats.saveDraft(org, colleague, ids.chat, ids.answer, "x"), refused);
  await assert.rejects(lib.chats.saveDraft(org, owner, ids.chat, ids.question, "x"), refused, "a question isn't a draft");
  await assert.rejects(lib.chats.saveDraft(org, owner, ids.chat, "nonsense", "x"), refused);
});

test("a guest sees the version that was shared until it is shared again", opts, async () => {
  const seen = () => lib.db.withOrg(org, async (db) => (await lib.spaces.guestDraft(db, ids.space, ids.answer))!.content);
  const share = () =>
    lib.db.withOrg(org, async (db) => lib.spaces.addItem(db, org, owner, await lib.spaces.requireOpenSpace(db, owner, ids.space), "draft", ids.answer));
  await share();
  assert.equal(await seen(), "# Mine");
  await lib.chats.saveDraft(org, owner, ids.chat, ids.answer, "# Private notes");
  assert.equal(await seen(), "# Mine");
  await share();
  assert.equal(await seen(), "# Private notes");
});

test("going back removes the edit, and the log has one line each way", opts, async () => {
  await lib.chats.saveDraft(org, owner, ids.chat, ids.answer, null);
  assert.equal((await answer()).edited, null);
  const log = await lib.db.withOrg(org, (db) => db.query<{ action: string }>("SELECT action FROM audit_events WHERE action LIKE 'draft.%' ORDER BY created_at"));
  assert.deepEqual(log.rows.map((r) => r.action), ["draft.edited", "draft.restored"]);
});
