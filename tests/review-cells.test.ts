// Filling review tables: hand edits survive a refill, failed cells are tried again,
// one cell can be rerun, and a column can be changed without losing its answers.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;

const org = randomUUID();
const owner = randomUUID();
const viewer = randomUUID();
const ids = { vault: "", doc: "", doc2: "", table: "", col: "" };
const TWO = 2;

type Lib = {
  db: typeof import("../lib/db");
  review: typeof import("../lib/review");
  team: typeof import("../lib/review-team");
  ask: typeof import("../lib/review-ask");
  columns: typeof import("../lib/review-columns");
};
let lib: Lib;
type CellRow = { status: string; answer: string; ai_answer: string; manual: boolean; stale: boolean; found: boolean };

const cellOf = (doc: string) =>
  lib.db.withOrg(org, async (db) =>
    (await db.query<CellRow>("SELECT status, answer, ai_answer, manual, stale, found FROM review_cells WHERE column_id = $1 AND document_id = $2", [ids.col, doc])).rows[0],
  );
const setCell = (doc: string, sql: string) => lib.db.withOrg(org, (db) => db.query(`UPDATE review_cells SET ${sql} WHERE column_id = $1 AND document_id = $2`, [ids.col, doc]));
const editByHand = (doc: string, answer: string) =>
  lib.db.withOrg(org, (db) =>
    lib.team.editCell(db, { orgId: org, userId: owner, userName: "Olive", base: "https://app.test" }, { id: ids.table, vault_id: ids.vault, name: "Leases" }, { columnId: ids.col, documentId: doc, answer }),
  );

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    review: await import("../lib/review"),
    team: await import("../lib/review-team"),
    ask: await import("../lib/review-ask"),
    columns: await import("../lib/review-columns"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Cells firm')", [org]);
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) SELECT id, id::text || '@example.com', 'Person', 'x' FROM unnest($1::uuid[]) AS id", [[owner, viewer]]);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member')", [org, owner, viewer]);
  await lib.db.withOrg(org, async (db) => {
    const one = async (sql: string, args: unknown[]) => (await db.query<{ id: string }>(sql, args)).rows[0].id;
    ids.vault = await one("INSERT INTO vaults (org_id, name, created_by, visibility) VALUES ($1, 'Leases', $2, 'private') RETURNING id", [org, owner]);
    await db.query("INSERT INTO vault_members (org_id, vault_id, user_id, role) VALUES ($1, $2, $3, 'view')", [org, ids.vault, viewer]);
    const doc = "INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status, page_count) VALUES ($1, $2, $3, 'text/plain', 5, 'x', 'ready', 1) RETURNING id";
    ids.doc = await one(doc, [org, ids.vault, "lease-1.txt"]);
    ids.doc2 = await one(doc, [org, ids.vault, "lease-2.txt"]);
    await db.query(
      "INSERT INTO document_pages (org_id, document_id, page_no, text) VALUES ($1, $2, 1, 'This lease is governed by the law of New York.'), ($1, $3, 1, 'This lease is governed by the law of Delaware.')",
      [org, ids.doc, ids.doc2],
    );
    ids.table = await one("INSERT INTO review_tables (org_id, vault_id, name, created_by) VALUES ($1, $2, 'Leases', $3) RETURNING id", [org, ids.vault, owner]);
  });
});

beforeEach(async () => {
  if (!url) return;
  await lib.db.withOrg(org, async (db) => {
    await db.query("DELETE FROM review_columns WHERE table_id = $1", [ids.table]);
    const r = await db.query<{ id: string }>("INSERT INTO review_columns (org_id, table_id, label, question, position) VALUES ($1, $2, 'Governing law', 'What law governs this lease?', 0) RETURNING id", [org, ids.table]);
    ids.col = r.rows[0].id;
  });
  await lib.review.runReviewJob(org, owner, ids.table);
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = $1", [org]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[owner, viewer]]);
  await lib.db.getPool().end();
});

/** The column as the AI would be asked it. */
async function askedColumn() {
  const c = (await lib.review.getReviewTable(org, owner, ids.table))?.columns.find((x) => x.id === ids.col);
  assert.ok(c);
  return c;
}

test("a refill after a new file version keeps the answer a lawyer typed", opts, async () => {
  await editByHand(ids.doc, "New York, see side letter");
  await setCell(ids.doc, "stale = true");
  await setCell(ids.doc2, "stale = true, answer = 'old'");
  await lib.review.runReviewJob(org, owner, ids.table);
  const kept = await cellOf(ids.doc);
  assert.equal(kept.answer, "New York, see side letter");
  assert.equal(kept.manual, true);
  assert.equal(kept.stale, true, "still marked, so the lawyer checks it against the new version");
  assert.notEqual((await cellOf(ids.doc2)).answer, "old", "the AI cell was read again");
  assert.equal((await lib.review.reviewProgress(org, owner, ids.table))?.remaining, 0, "a kept edit does not count as left to fill");
});

test("an edit made while the AI is still reading wins over the AI answer", opts, async () => {
  await editByHand(ids.doc, "Typed while the fill ran");
  await lib.review.saveCell(org, await askedColumn(), { id: ids.doc, version: 1 }, { status: "done", answer: "AI answer", quote: "", page: null, found: true, note: "" });
  assert.equal((await cellOf(ids.doc)).answer, "Typed while the fill ran");
});

test("saving an edit clears the out of date mark", opts, async () => {
  await setCell(ids.doc, "stale = true");
  await editByHand(ids.doc, "Checked against the new version");
  assert.equal((await cellOf(ids.doc)).stale, false);
});

test("a failed cell counts as left to fill and the next fill tries it again", opts, async () => {
  await setCell(ids.doc, "status = 'error', answer = '', found = false");
  assert.equal((await lib.review.reviewProgress(org, owner, ids.table))?.remaining, 1);
  await lib.review.runReviewJob(org, owner, ids.table);
  assert.equal((await cellOf(ids.doc)).status, "done");
});

test("one cell can be rerun without touching the others", opts, async () => {
  await setCell(ids.doc, "answer = 'old one'");
  await setCell(ids.doc2, "answer = 'old two'");
  await lib.review.rerunCell(org, owner, ids.table, { columnId: ids.col, documentId: ids.doc, edited: "" });
  assert.notEqual((await cellOf(ids.doc)).answer, "old one");
  assert.equal((await cellOf(ids.doc2)).answer, "old two");
});

test("a rerun replaces a hand edit only when it is the edit the person saw", opts, async () => {
  await editByHand(ids.doc, "First edit");
  const seen = (await lib.review.getReviewTable(org, owner, ids.table))?.cells.find((c) => c.document_id === ids.doc)?.edited_mark ?? "";
  assert.ok(seen);
  await editByHand(ids.doc, "Newer edit by a colleague");
  await lib.review.rerunCell(org, owner, ids.table, { columnId: ids.col, documentId: ids.doc, edited: seen });
  assert.equal((await cellOf(ids.doc)).answer, "Newer edit by a colleague");
  const now = (await lib.review.getReviewTable(org, owner, ids.table))?.cells.find((c) => c.document_id === ids.doc)?.edited_mark ?? "";
  await lib.review.rerunCell(org, owner, ids.table, { columnId: ids.col, documentId: ids.doc, edited: now });
  assert.equal((await cellOf(ids.doc)).manual, false);
});

test("only people who can edit the Vault can rerun a cell or change a column", opts, async () => {
  assert.equal(await lib.review.startRerun(org, viewer, ids.table, { columnId: ids.col, documentId: ids.doc, edited: "" }), false);
  await assert.rejects(
    lib.db.withOrg(org, (db) => lib.columns.updateColumn(db, org, viewer, ids.col, { label: "Law", question: "Which law?", kind: "text" })),
    (e: { status?: number }) => e.status === 403 || e.status === 404,
  );
});

test("changing a column's question keeps the answers and marks them out of date; a new name does not", opts, async () => {
  const change = (label: string, question: string, kind = "text", options: string[] = []) => lib.db.withOrg(org, (db) => lib.columns.updateColumn(db, org, owner, ids.col, { label, question, kind, options }));
  await change("Law", "What law governs this lease?");
  assert.equal((await cellOf(ids.doc)).stale, false);
  const before = (await cellOf(ids.doc)).answer;
  await change("Law", "Which state's law governs, and where are disputes heard?");
  assert.deepEqual([(await cellOf(ids.doc)).stale, (await cellOf(ids.doc)).answer], [true, before]);
  const data = await lib.review.getReviewTable(org, owner, ids.table);
  assert.equal(data?.columns[0].label, "Law");
});

test("a pick-list column needs at least two choices and answers with one of them", opts, async () => {
  const change = (options: string[]) => lib.db.withOrg(org, (db) => lib.columns.updateColumn(db, org, owner, ids.col, { label: "Law", question: "What law governs this lease?", kind: "tag", options }));
  await assert.rejects(change(["New York"]), (e: { status?: number }) => e.status === 400);
  await change(["New York", " Delaware ", "Delaware", ""]);
  const data = await lib.review.getReviewTable(org, owner, ids.table);
  assert.deepEqual(data?.columns[0].options, ["New York", "Delaware"], "trimmed, no blanks, no repeats");
  await lib.review.runReviewJob(org, owner, ids.table);
  assert.equal((await cellOf(ids.doc)).answer, "New York");
  assert.equal((await cellOf(ids.doc2)).answer, "Delaware");
});

test("asking about a table sees cells the review could not find, and says when cells were left out", opts, async () => {
  const cell = (n: number, found: boolean) => ({ columnId: ids.col, documentId: ids.doc, label: "Liability cap", filename: `lease-${n}.txt`, answer: found ? "$1m" : "", quote: "", page: null, found });
  const r = await lib.ask.askTable("Leases", "Which leases have a liability cap that was not found?", [cell(1, true), cell(2, false)]);
  assert.equal(r.sources.length, TWO);
  assert.equal(r.sources[1].answer, "Not found");
  assert.equal(r.leftOut, 0);
  const many = await lib.ask.askTable("Leases", "Which leases have a cap?", Array.from({ length: 700 }, (_, i) => cell(i, true)));
  assert.equal(many.leftOut, 100);
});
