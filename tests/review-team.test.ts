// Review tables for teams: who can be assigned or mentioned, notifications and email,
// hand edits that keep the AI answer, comments, "ask about this table", firm separation and export.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import JSZip from "jszip";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const BAD_REQUEST = 400;
const NOT_FOUND = 404;
const OK = 200;
const TWO = 2;

const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), "wl-rt-"));
process.env.STORAGE_DIR = storageDir;
delete process.env.S3_BUCKET;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.STRIPE_SECRET_KEY;

const orgA = randomUUID();
const orgB = randomUUID();
const owner = randomUUID();
const added = randomUUID();
const notAdded = randomUUID();
const walled = randomUUID();
const outsider = randomUUID();
const people = [owner, added, notAdded, walled, outsider];
const ids = { matter: "", vault: "", doc: "", doc2: "", table: "", col: "" };

type Lib = {
  db: typeof import("../lib/db");
  team: typeof import("../lib/review-team");
  notes: typeof import("../lib/notifications");
  ask: typeof import("../lib/review-ask");
  data: typeof import("../lib/data-controls");
};
let lib: Lib;

// A stand-in for Resend that records each email.
const sent: { to: string; subject: string }[] = [];
const mailServer = http.createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on("data", (c: Buffer) => chunks.push(c));
  req.on("end", () => {
    sent.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    res.writeHead(OK, { "Content-Type": "application/json" }).end("{}");
  });
});

const actor = (userId = owner) => ({ orgId: orgA, userId, userName: "Olive Owner", base: "https://app.test" });
const table = () => ({ id: ids.table, vault_id: ids.vault, name: "Lease terms" });

before(async () => {
  if (!url) return;
  await new Promise<void>((done) => mailServer.listen(0, "127.0.0.1", done));
  process.env.RESEND_API_KEY = "test-key";
  process.env.RESEND_API_URL = `http://127.0.0.1:${(mailServer.address() as AddressInfo).port}/emails`;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    team: await import("../lib/review-team"),
    notes: await import("../lib/notifications"),
    ask: await import("../lib/review-ask"),
    data: await import("../lib/data-controls"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Team firm A'), ($2, 'Team firm B')", [orgA, orgB]);
  await lib.db.query(
    "INSERT INTO users (id, email, name, password_hash) SELECT id, id::text || '@example.com', 'Person ' || left(id::text, 4), 'x' FROM unnest($1::uuid[]) AS id",
    [people],
  );
  await lib.db.query(
    `INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member'), ($1, $4, 'member'), ($1, $5, 'member'), ($6, $7, 'owner')`,
    [orgA, owner, added, notAdded, walled, orgB, outsider],
  );
  await lib.db.withOrg(orgA, async (db) => {
    const one = async (sql: string, args: unknown[]) => (await db.query<{ id: string }>(sql, args)).rows[0].id;
    ids.matter = await one("INSERT INTO matters (org_id, name, created_by) VALUES ($1, 'Lease review', $2) RETURNING id", [orgA, owner]);
    ids.vault = await one("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'Leases', $2, 'private', $3) RETURNING id", [orgA, owner, ids.matter]);
    await db.query("INSERT INTO vault_members (org_id, vault_id, user_id, role) VALUES ($1, $2, $3, 'edit'), ($1, $2, $4, 'edit')", [orgA, ids.vault, added, walled]);
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [orgA, ids.matter, walled, owner]);
    const doc = "INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, $3, 'text/plain', 5, 'x', 'ready') RETURNING id";
    ids.doc = await one(doc, [orgA, ids.vault, "lease-1.txt"]);
    ids.doc2 = await one(doc, [orgA, ids.vault, "lease-2.txt"]);
    ids.table = await one("INSERT INTO review_tables (org_id, vault_id, name, created_by) VALUES ($1, $2, 'Lease terms', $3) RETURNING id", [orgA, ids.vault, owner]);
    ids.col = await one("INSERT INTO review_columns (org_id, table_id, label, question, position) VALUES ($1, $2, 'Governing law', 'What law governs?', 0) RETURNING id", [orgA, ids.table]);
    await db.query(
      "INSERT INTO review_cells (org_id, column_id, document_id, status, answer, quote, page_no, found) VALUES ($1, $2, $3, 'done', 'New York', 'governed by New York law', 1, true), ($1, $2, $4, 'done', 'Delaware', 'Delaware law applies', 2, true)",
      [orgA, ids.col, ids.doc, ids.doc2],
    );
  });
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [people]);
  fs.rmSync(storageDir, { recursive: true, force: true });
  mailServer.close();
  await lib.db.getPool().end();
});

test("only people who can see the Vault can be assigned or mentioned: no walled, unadded or outside people", opts, async () => {
  const team = await lib.db.withOrg(orgA, (db) => lib.team.teamMembers(db, orgA, ids.vault));
  const found = new Set(team.map((m) => m.id));
  assert.ok(found.has(owner), "the owner (an admin)");
  assert.ok(found.has(added), "a person added to the private Vault");
  assert.ok(!found.has(notAdded), "a member not added to the private Vault");
  assert.ok(!found.has(walled), "a person walled off from the matter, even though added");
  assert.ok(!found.has(outsider), "a person from another firm");
});

test("assigning a row notifies and emails the reviewer; a person without access is refused", opts, async () => {
  sent.length = 0;
  await lib.db.withOrg(orgA, (db) => lib.team.assignRow(db, actor(), table(), ids.doc, added));
  const notes = await lib.db.withOrg(orgA, (db) => lib.notes.listNotifications(db, added));
  assert.equal(notes.length, 1);
  assert.equal(notes[0].kind, "assigned");
  assert.ok(notes[0].link.startsWith(`/vault/${ids.vault}/review/${ids.table}?doc=${ids.doc}`));
  assert.equal(sent.length, 1, "one email went out");
  assert.equal(sent[0].to, `${added}@example.com`);
  await assert.rejects(
    lib.db.withOrg(orgA, (db) => lib.team.assignRow(db, actor(), table(), ids.doc2, notAdded)),
    (e: { status?: number }) => e.status === BAD_REQUEST,
  );
  await assert.rejects(
    lib.db.withOrg(orgA, (db) => lib.team.assignRow(db, actor(), table(), ids.doc2, walled)),
    (e: { status?: number }) => e.status === BAD_REQUEST,
  );
  const waiting = await lib.db.withOrg(orgA, (db) => lib.team.reviewWaiting(db, added));
  assert.equal(waiting, TWO, "one unread notification plus one open assigned row");
  await lib.db.withOrg(orgA, (db) => db.query("INSERT INTO notifications (org_id, user_id, kind, title, body, link) VALUES ($1, $2, 'request_due', 'A request is due', '', '/matters')", [orgA, added]));
  assert.equal(await lib.db.withOrg(orgA, (db) => lib.team.reviewWaiting(db, added)), TWO, "a notice about something else doesn't count for review tables");
  await lib.db.withOrg(orgA, (db) => db.query("DELETE FROM notifications WHERE user_id = $1 AND kind = 'request_due'", [added]));
  const assigned = await lib.db.withOrg(orgA, (db) => lib.team.assignedTables(db, added));
  assert.deepEqual(assigned.map((t) => t.open), [1]);
  const other = await lib.db.withOrg(orgB, async (db) => (await db.query("SELECT 1 FROM review_assignments UNION ALL SELECT 1 FROM notifications")).rows);
  assert.equal(other.length, 0, "firm B sees no assignments or notifications");
});

test("a comment mentions only people with access, notifies them, and can be resolved", opts, async () => {
  sent.length = 0;
  const commentId = await lib.db.withOrg(orgA, (db) =>
    lib.team.addComment(db, actor(), table(), { columnId: ids.col, documentId: ids.doc, body: "@Person check this", mentions: [added, notAdded, outsider, owner] }),
  );
  const state = await lib.db.withOrg(orgA, (db) => lib.team.teamState(db, ids.table));
  const c = state.comments.find((x) => x.id === commentId);
  assert.deepEqual(new Set(c?.mentions), new Set([added, owner]), "people without access are dropped");
  const mentions = await lib.db.withOrg(orgA, async (db) => (await lib.notes.listNotifications(db, added)).filter((n) => n.kind === "mention"));
  assert.equal(mentions.length, 1);
  assert.ok(mentions[0].link.includes(`col=${ids.col}`), "the link opens the cell");
  assert.equal((await lib.db.withOrg(orgA, (db) => lib.notes.listNotifications(db, owner))).length, 0, "no notification for mentioning yourself");
  assert.equal(sent.length, 1);

  await lib.db.withOrg(orgA, (db) => lib.team.resolveComment(db, actor(added), table(), commentId, true));
  const resolved = (await lib.db.withOrg(orgA, (db) => lib.team.teamState(db, ids.table))).comments.find((x) => x.id === commentId);
  assert.ok(resolved?.resolved_at);
  await assert.rejects(
    lib.db.withOrg(orgA, (db) => lib.team.addComment(db, actor(), table(), { columnId: ids.col, documentId: ids.doc, body: "  ", mentions: [] })),
    (e: { status?: number }) => e.status === BAD_REQUEST,
  );

  await lib.db.withOrg(orgA, (db) => lib.notes.markRead(db, added, lib.team.tableLink(table())));
  assert.equal(await lib.db.withOrg(orgA, (db) => lib.notes.unreadCount(db, added)), 0, "opening the table clears its notifications");
});

test("a hand edit keeps the AI answer, a second edit keeps the first AI answer, and it can be put back", opts, async () => {
  const cellOf = () =>
    lib.db.withOrg(orgA, async (db) =>
      (await db.query<{ answer: string; ai_answer: string; manual: boolean; edited_by: string | null }>("SELECT answer, ai_answer, manual, edited_by FROM review_cells WHERE column_id = $1 AND document_id = $2", [ids.col, ids.doc])).rows[0],
    );
  await lib.db.withOrg(orgA, (db) => lib.team.editCell(db, actor(added), table(), { columnId: ids.col, documentId: ids.doc, answer: "New York (amended 2024)" }));
  assert.deepEqual(await cellOf(), { answer: "New York (amended 2024)", ai_answer: "New York", manual: true, edited_by: added });
  await lib.db.withOrg(orgA, (db) => lib.team.editCell(db, actor(), table(), { columnId: ids.col, documentId: ids.doc, answer: "New York, see side letter" }));
  assert.equal((await cellOf()).ai_answer, "New York", "the AI answer is not lost on a second edit");
  const state = await lib.db.withOrg(orgA, (db) => lib.team.teamState(db, ids.table));
  assert.equal(state.editors.length, 1);
  await lib.db.withOrg(orgA, (db) => lib.team.editCell(db, actor(), table(), { columnId: ids.col, documentId: ids.doc, answer: null }));
  assert.deepEqual(await cellOf(), { answer: "New York", ai_answer: "New York", manual: false, edited_by: null });
  await assert.rejects(
    lib.db.withOrg(orgA, (db) => lib.team.editCell(db, actor(), table(), { columnId: randomUUID(), documentId: ids.doc, answer: "x" })),
    (e: { status?: number }) => e.status === NOT_FOUND,
  );
});

test("ask about this table cites cells by number in demo mode", opts, async () => {
  const cell = (documentId: string, filename: string, answer: string) => ({ columnId: ids.col, documentId, label: "Governing law", filename, answer, quote: "", page: 1, found: true });
  const r = await lib.ask.askTable("Lease terms", "Which leases use Delaware law?", [cell(ids.doc, "lease-1.txt", "New York"), cell(ids.doc2, "lease-2.txt", "Delaware")]);
  assert.equal(r.sources.length, TWO);
  assert.ok(r.answer.includes("[2]"), "the Delaware cell is cited");
  assert.ok(!r.answer.includes("[1]"), "the New York cell is not");
  const none = await lib.ask.askTable("Lease terms", "anything", []);
  assert.equal(none.sources.length, 0);
});

test("the firm export includes the table's comments", opts, async () => {
  const { getFile, putFile } = await import("../lib/storage");
  await putFile("x", Buffer.from("lease text"));
  const exportId = await lib.data.requestExport(orgA, owner);
  await lib.data.buildExport(orgA, exportId);
  const row = await lib.db.withOrg(orgA, async (db) => (await db.query<{ storage_key: string }>("SELECT storage_key FROM data_exports WHERE id = $1", [exportId])).rows[0]);
  const zip = await JSZip.loadAsync(await getFile(row.storage_key));
  const notes = zip.file("review tables/Leases/Lease terms - comments.csv");
  assert.ok(notes, "comments file is there");
  assert.ok((await notes.async("string")).includes("check this"));
});
