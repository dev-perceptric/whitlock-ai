// Ethical walls: a walled person must not reach anything filed under the matter,
// through any path (Vault pages, files, folders, tables, threads, runs, search),
// and every blocked try must be in the audit log. Firm admins are not exempt.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const NOT_FOUND = 404;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };

const org = randomUUID();
const lead = randomUUID();
const walledAdmin = randomUUID();
const walledMember = randomUUID();
const outsider = randomUUID();
const ids = { matter: "", vault: "", firmVault: "", doc: "", folder: "", table: "", chat: "", ownChat: "", run: "", workflow: "" };

type Lib = {
  db: typeof import("../lib/db");
  access: typeof import("../lib/access");
  chats: typeof import("../lib/chats");
  workflows: typeof import("../lib/workflows");
  matters: typeof import("../lib/matters");
};
let lib: Lib;

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    access: await import("../lib/access"),
    chats: await import("../lib/chats"),
    workflows: await import("../lib/workflows"),
    matters: await import("../lib/matters"),
  };
  const { query, withOrg } = lib.db;
  await query("INSERT INTO organizations (id, name) VALUES ($1, 'Wall firm')", [org]);
  const people: [string, string][] = [
    [lead, "member"],
    [walledAdmin, "admin"],
    [walledMember, "member"],
    [outsider, "member"],
  ];
  await Promise.all(people.map(([id]) => query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'T', 'x')", [id, `${id}@example.com`])));
  await Promise.all(people.map(([id, role]) => query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3)", [org, id, role])));
  await withOrg(org, async (db) => {
    const one = async (sql: string, args: unknown[]) => (await db.query<{ id: string }>(sql, args)).rows[0].id;
    ids.matter = await one("INSERT INTO matters (org_id, name) VALUES ($1, 'Project Falcon') RETURNING id", [org]);
    await db.query("INSERT INTO matter_members (org_id, matter_id, user_id, role) VALUES ($1, $2, $3, 'lead')", [org, ids.matter, lead]);
    ids.vault = await one("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'Falcon deal', $2, 'firm', $3) RETURNING id", [org, lead, ids.matter]);
    ids.firmVault = await one("INSERT INTO vaults (org_id, name, created_by, visibility) VALUES ($1, 'Other work', $2, 'firm') RETURNING id", [org, lead]);
    ids.folder = await one("INSERT INTO folders (org_id, vault_id, name) VALUES ($1, $2, 'Drafts') RETURNING id", [org, ids.vault]);
    ids.doc = await one(
      "INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, 'spa.txt', 'text/plain', 5, 'x', 'ready') RETURNING id",
      [org, ids.vault],
    );
    await db.query("INSERT INTO document_pages (org_id, document_id, page_no, text) VALUES ($1, $2, 1, 'purchase price falcon')", [org, ids.doc]);
    await db.query("INSERT INTO chunks (org_id, vault_id, document_id, page_no, seq, text) VALUES ($1, $2, $3, 1, 0, 'purchase price falcon')", [org, ids.vault, ids.doc]);
    ids.table = await one("INSERT INTO review_tables (org_id, vault_id, name) VALUES ($1, $2, 'Terms') RETURNING id", [org, ids.vault]);
    ids.chat = await one("INSERT INTO chats (org_id, user_id, vault_id, matter_id, title, shared) VALUES ($1, $2, $3, $4, 'Falcon price', true) RETURNING id", [org, lead, ids.vault, ids.matter]);
    // A thread the walled member started before the wall went up.
    ids.ownChat = await one("INSERT INTO chats (org_id, user_id, vault_id, matter_id, title) VALUES ($1, $2, $3, $4, 'My old thread') RETURNING id", [org, walledMember, ids.vault, ids.matter]);
    ids.workflow = await one("INSERT INTO workflows (org_id, name, steps) VALUES ($1, 'W', '[]') RETURNING id", [org]);
    ids.run = await one("INSERT INTO workflow_runs (org_id, workflow_id, status, created_by, matter_id, input_label) VALUES ($1, $2, 'done', $3, $4, 'Test input') RETURNING id", [org, ids.workflow, walledMember, ids.matter]);
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, reason) VALUES ($1, $2, $3, 'conflict'), ($1, $2, $4, 'conflict')", [org, ids.matter, walledAdmin, walledMember]);
  });
});

after(async () => {
  if (!url) return;
  const { query, getPool } = lib.db;
  await query("DELETE FROM organizations WHERE id = $1", [org]);
  await query("DELETE FROM users WHERE id = ANY($1)", [[lead, walledAdmin, walledMember, outsider]]);
  await getPool().end();
});

const walled = [walledAdmin, walledMember];

test("walled people get no access to the matter's Vault, admins included", opts, async () => {
  await lib.db.withOrg(org, async (db) => {
    const results = await Promise.all(walled.map((u) => lib.access.vaultAccess(db, u, ids.vault)));
    results.forEach((a) => assert.deepEqual(a, { see: false, edit: false, manage: false }));
    assert.equal((await lib.access.vaultAccess(db, outsider, ids.vault)).see, true, "others in the firm still see a firm Vault");
    assert.equal((await lib.access.vaultAccess(db, walledMember, ids.firmVault)).see, true, "the wall covers this matter only");
  });
});

test("every require* check returns 404 for walled people", opts, async () => {
  const checks = (db: import("../lib/db").Db, u: string) => [
    () => lib.access.requireVault(db, u, ids.vault, "see"),
    () => lib.access.requireDoc(db, u, ids.doc, "see"),
    () => lib.access.requireFolder(db, u, ids.folder, "see"),
    () => lib.access.requireTable(db, u, ids.table, "see"),
    () => lib.access.requireMatter(db, u, ids.matter),
    () => lib.matters.requireOpenMatter(db, u, ids.matter),
  ];
  await Promise.all(
    walled.map((u) =>
      lib.db.withOrg(org, async (db) => {
        await checks(db, u).reduce(async (prev, check) => {
          await prev;
          await assert.rejects(check, (err: { status?: number }) => err.status === NOT_FOUND);
        }, Promise.resolve());
      }),
    ),
  );
});

test("lists and search leave out the matter's Vaults and threads", opts, async () => {
  await lib.db.withOrg(org, async (db) => {
    const vaults = await db.query<{ id: string }>(`SELECT v.id FROM vaults v WHERE ${lib.access.visibleVaultSql("v", "$1")}`, [walledAdmin]);
    assert.ok(!vaults.rows.some((v) => v.id === ids.vault));
    assert.ok(vaults.rows.some((v) => v.id === ids.firmVault));
    const chats = await db.query(`SELECT id FROM chats WHERE user_id = $1 AND ${lib.access.notWalledSql("matter_id", "$1")}`, [walledMember]);
    assert.equal(chats.rows.length, 0, "the walled member's own old thread is hidden");
    const matters = await lib.matters.listMatters(db, walledMember);
    assert.ok(!matters.some((m) => m.id === ids.matter), "the matter is not listed");
  });
});

test("threads and runs under the matter are out of reach", opts, async () => {
  assert.equal(await lib.chats.getSharedChat(org, walledAdmin, ids.chat), null, "shared thread");
  assert.equal(await lib.chats.getChat(org, walledMember, ids.ownChat), null, "own thread from before the wall");
  assert.equal(await lib.workflows.getRun(org, walledMember, ids.run), null, "own workflow run");
  assert.ok(await lib.chats.getSharedChat(org, outsider, ids.chat), "others can still open the shared thread");
});

test("a walled person cannot file new work under the matter", opts, async () => {
  await assert.rejects(
    () => lib.workflows.startRun(org, walledMember, ids.workflow, {}, ids.matter),
    (err: { status?: number }) => err.status === NOT_FOUND || err.status === BAD_REQUEST,
  );
  await assert.rejects(() => lib.chats.createChat(org, walledMember, ids.vault, "hi", { web: false, edgar: false, caselaw: false, eulaw: false, statutes: false }), (err: { status?: number }) => err.status === NOT_FOUND);
});

test("blocked tries are written to the audit log", opts, async () => {
  const rows = await lib.db.withOrg(org, (db) =>
    db.query<{ user_id: string }>("SELECT user_id FROM audit_events WHERE action = 'wall.blocked'"),
  );
  const who = new Set(rows.rows.map((r) => r.user_id));
  assert.ok(who.has(walledAdmin) && who.has(walledMember), `audit has both walled people (${rows.rows.length} rows)`);
});

test("a closed matter's Vaults are read-only", opts, async () => {
  await lib.db.withOrg(org, async (db) => {
    await db.query("UPDATE matters SET status = 'closed' WHERE id = $1", [ids.matter]);
    const a = await lib.access.vaultAccess(db, lead, ids.vault);
    assert.deepEqual(a, { see: true, edit: false, manage: false, closed: true });
    await assert.rejects(lib.access.requireVault(db, lead, ids.vault, "edit"), (e: { status: number }) => e.status === FORBIDDEN);
    await assert.rejects(lib.access.requireVault(db, walledMember, ids.vault, "edit"), (e: { status: number }) => e.status === NOT_FOUND);
    await db.query("UPDATE matters SET status = 'open' WHERE id = $1", [ids.matter]);
  });
});
