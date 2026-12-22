// New versions sent through the large-file upload, and tracked changes saved as a version.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { textToDocx } from "../lib/docx";
import { applyRedline } from "../lib/redline";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;
const org = randomUUID();
const [olive, pat] = [randomUUID(), randomUUID()];
let vaultId = "";
let docId = "";
let L: { up: typeof import("../lib/uploads"); ver: typeof import("../lib/versions"); vaults: typeof import("../lib/vaults"); dbx: typeof import("../lib/db"); changes: typeof import("../lib/file-changes") };

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  const [up, ver, vaults, dbx, changes] = await Promise.all([import("../lib/uploads"), import("../lib/versions"), import("../lib/vaults"), import("../lib/db"), import("../lib/file-changes")]);
  L = { up, ver, vaults, dbx, changes };
  await dbx.query("INSERT INTO organizations (id, name) VALUES ($1, 'Version firm')", [org]);
  for (const [id, name] of [[olive, "Olive"], [pat, "Pat"]]) {
    await dbx.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, $3, 'x')", [id, `${id}@example.com`, name]);
    await dbx.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [org, id]);
  }
  vaultId = await dbx.withOrg(org, async (db) => (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility) VALUES ($1, 'Deal', $2, 'private') RETURNING id", [org, olive])).rows[0].id);
  docId = (await vaults.ingestFile(org, olive, vaultId, new File(["Version one."], "Lease.txt"))).documentId!;
});
after(async () => {
  if (url) await L.dbx.query("DELETE FROM organizations WHERE id = $1", [org]);
});

const bytes = (text: string) => new Blob([text]).stream();
const versions = () => L.dbx.withOrg(org, (db) => L.ver.listVersions(db, docId));

test("a new version goes through the large-file upload and replaces the text", opts, async () => {
  const target = await L.up.startVersion(org, olive, docId, { name: "Lease v2.txt", size: 12 });
  await L.up.receiveData(org, olive, target.id, bytes("Version two."));
  await L.up.markSent(org, olive, target.id);
  assert.equal((await L.up.uploadState(org, olive, target.id)).status, "uploaded");
  await L.up.runUploadItem(org, target.id, olive);
  assert.equal((await L.up.uploadState(org, olive, target.id)).status, "ready");
  assert.deepEqual((await versions()).map((v) => [v.version, v.filename]), [[2, "Lease v2.txt"], [1, "Lease.txt"]]);
  const pages = await L.dbx.withOrg(org, async (db) => [await L.ver.versionPages(db, docId, 2), await L.ver.versionPages(db, docId, 1)]);
  assert.deepEqual(pages, [["Version two."], ["Version one."]]);
  const docs = await L.dbx.withOrg(org, (db) => db.query("SELECT 1 FROM documents WHERE vault_id = $1", [vaultId]));
  assert.equal(docs.rows.length, 1, "no second file is made");
});

test("a version can be up to 200 MB, and a zip or a file someone cannot edit is refused", opts, async () => {
  assert.ok((await L.up.startVersion(org, olive, docId, { name: "big.pdf", size: 190_000_000 })).id);
  await assert.rejects(L.up.startVersion(org, olive, docId, { name: "big.pdf", size: 210_000_000 }), /200 MB/);
  await assert.rejects(L.up.startVersion(org, olive, docId, { name: "all.zip", size: 10 }), /unsupported|zip/i);
  await assert.rejects(L.up.startVersion(org, pat, docId, { name: "x.txt", size: 10 }), /not found/i);
});

test("a version that cannot be read says why and leaves the file as it was", opts, async () => {
  const before = (await versions()).length;
  const target = await L.up.startVersion(org, olive, docId, { name: "bad.pdf", size: 5 });
  await L.up.receiveData(org, olive, target.id, bytes("oops!"));
  await L.up.markSent(org, olive, target.id);
  await L.up.runUploadItem(org, target.id, olive);
  const state = await L.up.uploadState(org, olive, target.id);
  assert.equal(state.status, "failed");
  assert.match(state.error ?? "", /could not read/i);
  assert.equal((await versions()).length, before);
  const shown = await L.up.recentBatches(org, olive, vaultId, 1);
  assert.ok(!shown.some((b) => b.items.some((i) => i.filename === "bad.pdf")), "versions stay out of the Vault's list of new files");
});

test("tracked changes in a file are listed, settled and saved as a new version", opts, async () => {
  const base = await textToDocx(["The Recipient shall protect it. The term is five years."], "NDA");
  const { file } = await applyRedline(base, [{ find: "shall", replace: "will", reason: "" }, { find: "five years", replace: "two years", reason: "" }]);
  const id = (await L.vaults.ingestFile(org, olive, vaultId, new File([new Uint8Array(file)], "NDA.docx"))).documentId!;
  const open = await L.changes.listChanges(org, olive, id);
  assert.deepEqual([open.version, open.changes.map((c) => c.added)], [1, ["will", "two"]]);
  const decisions = [{ id: open.changes[0].id, accept: true }, { id: open.changes[1].id, accept: false }];
  await assert.rejects(L.changes.settle(org, pat, id, 1, decisions, true), /not found/i);
  const made = await L.changes.settle(org, olive, id, 1, decisions, true);
  assert.equal(made.version, 2);
  assert.deepEqual((await L.changes.listChanges(org, olive, id)).changes, []);
  const text = await L.dbx.withOrg(org, (db) => L.ver.versionPages(db, id, 2));
  assert.match(text?.[0] ?? "", /Recipient will protect it\. The term is five years\./);
  await assert.rejects(L.changes.settle(org, olive, id, 1, decisions, true), /new version/i);
});
