// Exporting one matter with a list of fingerprints, and handing a leaver's work to a colleague.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), "wl-export-"));
process.env.STORAGE_DIR = storageDir;
delete process.env.S3_BUCKET;

const [org, owner, lead, leaver, heir] = Array.from({ length: 5 }, () => randomUUID());
let lib: { db: typeof import("../lib/db"); data: typeof import("../lib/data-controls"); storage: typeof import("../lib/storage"); hand: typeof import("../lib/handover") };
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

async function matterWith(name: string, by: string, visibility: string) {
  const [matter, vault, doc, chat, table] = Array.from({ length: 5 }, () => randomUUID());
  await lib.db.withOrg(org, async (db) => {
    await db.query("INSERT INTO matters (id, org_id, name) VALUES ($1, $2, $3)", [matter, org, name]);
    await db.query("INSERT INTO vaults (id, org_id, name, created_by, matter_id, visibility) VALUES ($1, $2, $3, $4, $5, $6)", [vault, org, `${name} files`, by, matter, visibility]);
    await db.query("INSERT INTO documents (id, org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, $3, $4, 'text/plain', 5, $5, 'ready')", [doc, org, vault, `${name}.txt`, `org/${org}/${doc}`]);
    await db.query("INSERT INTO chats (id, org_id, user_id, title, vault_id, matter_id) VALUES ($1, $2, $3, $4, $5, $6)", [chat, org, by, `${name} thread`, vault, matter]);
    await db.query("INSERT INTO messages (org_id, chat_id, role, content) VALUES ($1, $2, 'user', $3)", [org, chat, `${name} secret question`]);
    await db.query("INSERT INTO review_tables (id, org_id, vault_id, name, created_by) VALUES ($1, $2, $3, $4, $5)", [table, org, vault, `${name} table`, by]);
    await db.query("INSERT INTO review_assignments (org_id, table_id, document_id, user_id) VALUES ($1, $2, $3, $4)", [org, table, doc, by]);
  });
  await lib.storage.putFile(`org/${org}/${doc}`, Buffer.from(`${name} text`));
  return { matter, vault, doc, chat, table };
}
type Made = Awaited<ReturnType<typeof matterWith>>;
let alpha: Made, beta: Made, walled: Made;

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  const [db, data, storage, hand] = await Promise.all([import("../lib/db"), import("../lib/data-controls"), import("../lib/storage"), import("../lib/handover")]);
  lib = { db, data, storage, hand };
  await db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Export firm')", [org]);
  await db.query("INSERT INTO users (id, email, name, password_hash) SELECT id, id::text || '@example.com', 'P', 'x' FROM unnest($1::uuid[]) id", [[owner, lead, leaver, heir]]);
  await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member'), ($1, $4, 'member')", [org, owner, lead, heir]);
  alpha = await matterWith("Alpha", lead, "firm");
  beta = await matterWith("Beta", leaver, "private");
  walled = await matterWith("Walled", leaver, "private");
  await db.withOrg(org, async (c) => {
    await c.query("INSERT INTO matter_members (org_id, matter_id, user_id, role) VALUES ($1, $2, $3, 'lead'), ($1, $4, $3, 'lead'), ($1, $2, $5, 'member')", [org, beta.matter, leaver, walled.matter, heir]);
    await c.query("INSERT INTO walls (org_id, matter_id, user_id, reason) VALUES ($1, $2, $3, 'conflict')", [org, walled.matter, heir]);
    await c.query("INSERT INTO chats (org_id, user_id, title) VALUES ($1, $2, 'Personal question')", [org, leaver]);
    // A private Vault and a private thread of someone else, inside Alpha.
    const v = randomUUID();
    await c.query("INSERT INTO vaults (id, org_id, name, created_by, matter_id, visibility) VALUES ($1, $2, 'Hidden Vault', $3, $4, 'private')", [v, org, heir, alpha.matter]);
    await c.query("INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, 'hidden.txt', 'text/plain', 5, 'nowhere', 'ready')", [org, v]);
    await c.query("INSERT INTO chats (org_id, user_id, title, matter_id) VALUES ($1, $2, 'Private to heir', $3)", [org, heir, alpha.matter]);
  });
});
after(async () => {
  if (url) await lib.db.query("DELETE FROM organizations WHERE id = $1", [org]);
  fs.rmSync(storageDir, { recursive: true, force: true });
});

const build = async (matterId: string | null, userId: string) => {
  const id = await lib.data.requestExport(org, userId, matterId);
  await lib.data.buildExport(org, id);
  const { data } = await lib.data.exportFile(org, id, matterId, userId);
  return { id, data, zip: await JSZip.loadAsync(data) };
};

test("a matter's export holds that matter and nothing from another one", opts, async () => {
  const { zip } = await build(alpha.matter, lead);
  const names = Object.keys(zip.files);
  assert.ok(names.includes("files/Alpha files/Alpha.txt"));
  assert.ok(names.includes("threads/Alpha thread.md"));
  const all = (await Promise.all(names.filter((n) => !zip.files[n].dir).map(async (n) => `${n}\n${await zip.files[n].async("string")}`))).join("\n");
  for (const other of ["Beta", "Walled"]) assert.ok(!all.includes(other), other);
});

test("a matter's export leaves out what the person asking may not open", opts, async () => {
  const { zip } = await build(alpha.matter, lead);
  const names = Object.keys(zip.files).join("\n");
  assert.ok(!names.includes("hidden") && !names.includes("Hidden Vault"));
  assert.ok(!names.includes("Private to heir"));
  assert.ok(!names.includes("audit log.csv"), "the audit log is for admins");
});

test("every file in an export is listed with its SHA-256, in the form standard tools read", opts, async () => {
  const { zip } = await build(alpha.matter, lead);
  const list = (await zip.files["SHA256SUMS.txt"].async("string")).trimEnd().split("\n");
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir && n !== "SHA256SUMS.txt");
  assert.deepEqual(list.map((l) => l.slice(66)).sort(), names.sort());
  await Promise.all(list.map(async (l) => assert.equal(l.slice(0, 64), sha(await zip.files[l.slice(66)].async("nodebuffer")), l)));
});

test("a zip can be checked against the record of its export, and a changed one is not recognised", opts, async () => {
  const { data } = await build(alpha.matter, lead);
  const found = await lib.data.findExport(org, sha(data), owner);
  assert.equal(found?.what, "Alpha");
  assert.equal(await lib.data.findExport(org, sha(Buffer.concat([data, Buffer.from("x")])), owner), null);
  await assert.rejects(lib.data.findExport(org, "nope", owner), { status: 400 });
});

test("a matter's export can only be downloaded by the person who made it, and is not in the firm's list", opts, async () => {
  const { id } = await build(alpha.matter, lead);
  await assert.rejects(lib.data.exportFile(org, id, alpha.matter, heir), { status: 404 });
  await assert.rejects(lib.data.exportFile(org, id, beta.matter, lead), { status: 404 });
  await assert.rejects(lib.data.exportFile(org, id, null, owner), { status: 404 });
  assert.ok(!(await lib.data.listExports(org)).some((e) => e.id === id));
});

test("the firm's export still holds everything", opts, async () => {
  await lib.db.withOrg(org, (db) => db.query("DELETE FROM documents WHERE storage_key = 'nowhere'"));
  const { zip } = await build(null, owner);
  const names = Object.keys(zip.files);
  for (const n of ["files/Alpha files/Alpha.txt", "files/Beta files/Beta.txt", "threads/Private to heir.md", "audit log.csv", "SHA256SUMS.txt"]) assert.ok(names.includes(n), n);
});

test("people who left with work in their name are listed, and current members are not", opts, async () => {
  const left = await lib.hand.leftBehind(org);
  assert.deepEqual(left.map((p) => p.id), [leaver]);
  assert.equal(left[0].work.vaults, 2);
  assert.equal(left[0].work.threads, 2);
});

test("someone who left with only a workflow or a watched topic is listed", opts, async () => {
  const people = [randomUUID(), randomUUID()];
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) SELECT id, id::text || '@example.com', 'Q', 'x' FROM unnest($1::uuid[]) id", [people]);
  await lib.db.withOrg(org, async (c) => {
    await c.query("INSERT INTO workflows (org_id, name, steps, created_by) VALUES ($1, 'Lease check', '[]', $2)", [org, people[0]]);
    await c.query("INSERT INTO reg_watches (org_id, source, topic, created_by) VALUES ($1, 'eurlex', 'Privacy rules', $2)", [org, people[1]]);
  });
  const left = await lib.hand.leftBehind(org);
  assert.deepEqual(people.map((id) => left.find((p) => p.id === id)?.work).map((w) => [w?.workflows, w?.watches]), [[1, 0], [0, 1]]);
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [people]);
});

test("a handover moves the work, and keeps back what the new person is walled off from", opts, async () => {
  const r = await lib.hand.handOver(org, owner, leaver, heir);
  assert.deepEqual(r, { matters: 1, vaults: 1, threads: 1, rows: 1, watches: 0, workflows: 0, keptBack: 1 });
  await lib.db.withOrg(org, async (db) => {
    const one = async (sql: string, id: string) => (await db.query(sql, [id])).rows[0] as Record<string, unknown>;
    assert.equal((await one("SELECT created_by AS who FROM vaults WHERE id = $1", beta.vault)).who, heir);
    assert.equal((await one("SELECT user_id AS who FROM chats WHERE id = $1", beta.chat)).who, heir);
    assert.equal((await one("SELECT user_id AS who FROM review_assignments WHERE table_id = $1", beta.table)).who, heir);
    assert.equal((await one(`SELECT role FROM matter_members WHERE matter_id = $1 AND user_id = '${heir}'`, beta.matter)).role, "lead", "a member becomes the lead");
    assert.equal((await one("SELECT created_by AS who FROM vaults WHERE id = $1", walled.vault)).who, leaver);
    assert.equal((await db.query("SELECT 1 FROM chats WHERE title = 'Personal question' AND user_id = $1", [leaver])).rowCount, 1, "threads outside any matter stay private");
  });
});

test("work can't be taken from someone who still works here, or given to someone who does not", opts, async () => {
  await assert.rejects(lib.hand.handOver(org, owner, lead, heir), { status: 400 });
  await assert.rejects(lib.hand.handOver(org, owner, leaver, randomUUID()), { status: 400 });
});
