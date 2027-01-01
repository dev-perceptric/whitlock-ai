// Admin and data controls: legal hold, retention, full export, closing a firm, audit search, usage per person, feature switches.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const LOCKED = 423;
const BAD_REQUEST = 400;
const GONE = 410;
const CALLS = 2;
const FORBIDDEN = 403;
const HOLD_CODE = "WL001";
const RETENTION_DAYS = 30;
const OLD_DAYS = 40;
const CLOSE_DAYS = 30;
const DAY_MS = 86_400_000;
const TOKENS_IN = 120;
const TOKENS_OUT = 30;

const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), "wl-data-"));
process.env.STORAGE_DIR = storageDir;
delete process.env.S3_BUCKET;
delete process.env.STRIPE_SECRET_KEY;

const org = randomUUID();
const owner = randomUUID();
const member = randomUUID();

type Lib = {
  db: typeof import("../lib/db");
  data: typeof import("../lib/data-controls");
  matters: typeof import("../lib/matters");
  storage: typeof import("../lib/storage");
  search: typeof import("../lib/audit-search");
  usage: typeof import("../lib/usage");
  orgs: typeof import("../lib/orgs");
  billing: typeof import("../lib/billing");
};
let lib: Lib;

const statusOf = (status: number) => (e: { status?: number }) => e.status === status;
const holdError = (e: { code?: string }) => e.code === HOLD_CODE;

/** A matter with one Vault, one file (two versions), one thread and one review table. */
async function makeMatter(name: string, closedDaysAgo: number | null): Promise<{ matter: string; vault: string; doc: string; keys: string[] }> {
  const matter = randomUUID();
  const vault = randomUUID();
  const doc = randomUUID();
  const keys = [`org/${org}/${doc}`, `org/${org}/${doc}-v1`];
  await lib.db.withOrg(org, async (db) => {
    await db.query(
      "INSERT INTO matters (id, org_id, name, status, closed_at) VALUES ($1, $2, $3, $4, now() - make_interval(days => $5))",
      [matter, org, name, closedDaysAgo === null ? "open" : "closed", closedDaysAgo ?? 0],
    );
    await db.query("INSERT INTO vaults (id, org_id, name, created_by, matter_id) VALUES ($1, $2, $3, $4, $5)", [vault, org, `${name} files`, owner, matter]);
    await db.query(
      "INSERT INTO documents (id, org_id, vault_id, filename, mime_type, size_bytes, storage_key, status, created_by) VALUES ($1, $2, $3, $4, 'text/plain', 5, $5, 'ready', $6)",
      [doc, org, vault, `${name} lease.txt`, keys[0], owner],
    );
    await db.query(
      "INSERT INTO document_versions (org_id, document_id, version, filename, mime_type, size_bytes, storage_key, created_at) VALUES ($1, $2, 1, $3, 'text/plain', 5, $4, now())",
      [org, doc, `${name} lease.txt`, keys[1]],
    );
    await db.query("INSERT INTO chats (org_id, user_id, title, vault_id, matter_id) VALUES ($1, $2, $3, $4, $5)", [org, owner, `${name} thread`, vault, matter]);
    await db.query("INSERT INTO review_tables (org_id, vault_id, name, created_by) VALUES ($1, $2, $3, $4)", [org, vault, `${name} table`, owner]);
  });
  await lib.storage.putFile(keys[0], Buffer.from("v2 text"));
  await lib.storage.putFile(keys[1], Buffer.from("v1 text"));
  return { matter, vault, doc, keys };
}

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    data: await import("../lib/data-controls"),
    matters: await import("../lib/matters"),
    storage: await import("../lib/storage"),
    search: await import("../lib/audit-search"),
    usage: await import("../lib/usage"),
    orgs: await import("../lib/orgs"),
    billing: await import("../lib/billing"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Data firm')", [org]);
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Olive Owner', 'x'), ($3, $4, 'Max Member', 'x')", [
    owner,
    `${owner}@example.com`,
    member,
    `${member}@example.com`,
  ]);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member')", [org, owner, member]);
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = $1", [org]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[owner, member]]);
  fs.rmSync(storageDir, { recursive: true, force: true });
  await lib.db.getPool().end();
});

test("legal hold blocks deleting and unfiling, and lifting it allows them again", opts, async () => {
  const m = await makeMatter("Held", null);
  await lib.db.withOrg(org, (db) => lib.matters.setHold(db, org, owner, m.matter, true, "Smith v. Jones"));
  await assert.rejects(lib.db.withOrg(org, (db) => db.query("DELETE FROM documents WHERE id = $1", [m.doc])), holdError);
  await assert.rejects(lib.db.withOrg(org, (db) => db.query("DELETE FROM vaults WHERE id = $1", [m.vault])), holdError);
  await assert.rejects(lib.db.withOrg(org, (db) => db.query("DELETE FROM chats WHERE matter_id = $1", [m.matter])), holdError);
  await assert.rejects(lib.db.withOrg(org, (db) => db.query("UPDATE vaults SET matter_id = NULL WHERE id = $1", [m.vault])), holdError);
  const { isHoldError } = await import("../lib/errors");
  assert.ok(isHoldError(Object.assign(new Error("This matter is on legal hold."), { code: HOLD_CODE })), "the API answers 423 for this error");
  await lib.db.withOrg(org, (db) => lib.matters.setHold(db, org, owner, m.matter, false, ""));
  await lib.db.withOrg(org, (db) => db.query("DELETE FROM documents WHERE id = $1", [m.doc]));
  const events = await lib.search.searchAudit(org, owner, { user: "", action: "matter.hold", matter: m.matter, from: "", to: "" });
  assert.deepEqual(events.map((e) => e.action).sort(), ["matter.hold", "matter.hold_lifted"]);
});

test("retention clears closed matters past their date, skips held and recent ones, and audits each deletion", opts, async () => {
  const old = await makeMatter("Old", OLD_DAYS);
  const recent = await makeMatter("Recent", 1);
  const held = await makeMatter("Old held", OLD_DAYS);
  await lib.db.withOrg(org, (db) => lib.matters.setHold(db, org, owner, held.matter, true, "Audit"));
  await assert.rejects(lib.data.setRetention(org, owner, 0), statusOf(BAD_REQUEST));
  await lib.data.setRetention(org, owner, RETENTION_DAYS);

  const view = await lib.data.retentionView(org);
  const dueNames = view.due.map((d) => d.name);
  assert.ok(dueNames.includes("Old") && !dueNames.includes("Old held"), "held matters are not due");
  assert.equal(view.due.find((d) => d.name === "Old")?.files, 1);
  assert.ok(dueNames.includes("Recent"), "matters due within 30 days are listed ahead of time");
  assert.equal(view.held, 1);

  const cleared = await lib.data.runRetention(org, owner);
  assert.equal(cleared, 1);
  const left = await lib.db.withOrg(org, async (db) => ({
    vaults: (await db.query("SELECT 1 FROM vaults WHERE matter_id = $1", [old.matter])).rowCount,
    chats: (await db.query("SELECT 1 FROM chats WHERE matter_id = $1", [old.matter])).rowCount,
    heldVaults: (await db.query("SELECT 1 FROM vaults WHERE matter_id = $1", [held.matter])).rowCount,
    recentVaults: (await db.query("SELECT 1 FROM vaults WHERE matter_id = $1", [recent.matter])).rowCount,
  }));
  assert.deepEqual(left, { vaults: 0, chats: 0, heldVaults: 1, recentVaults: 1 });
  await assert.rejects(lib.storage.getFile(old.keys[0]));
  await assert.rejects(lib.storage.getFile(old.keys[1]));
  assert.equal((await lib.storage.getFile(held.keys[0])).toString(), "v2 text");
  const events = await lib.search.searchAudit(org, owner, { user: "", action: "retention.", matter: old.matter, from: "", to: "" });
  assert.deepEqual(
    events.map((e) => `${e.action}:${e.target}`).sort(),
    ["retention.file_deleted:Old lease.txt", "retention.matter_cleared:Old", "retention.table_deleted:Old table", "retention.thread_deleted:Old thread"],
  );
  await lib.data.setRetention(org, owner, null);
});

test("full export holds every file and version, threads, tables and the audit log", opts, async () => {
  const m = await makeMatter("Export", null);
  const id = await lib.data.requestExport(org, owner);
  assert.equal(await lib.data.requestExport(org, owner), id, "one export at a time");
  await lib.data.buildExport(org, id);
  const file = await lib.data.exportFile(org, id);
  const zip = await JSZip.loadAsync(file.data);
  const names = Object.keys(zip.files);
  assert.ok(names.includes("files/Export files/Export lease.txt"), names.join(", "));
  assert.equal(await zip.file("files/Export files/Export lease.txt")?.async("string"), "v2 text");
  assert.equal(await zip.file("files/Export files/older versions/v1 - Export lease.txt")?.async("string"), "v1 text");
  assert.ok(names.includes("threads/Export thread.md"));
  assert.ok(names.includes("review tables/Export files/Export table.csv"));
  assert.ok(((await zip.file("audit log.csv")?.async("string")) ?? "").includes("export.requested"));
  await lib.db.withOrg(org, (db) => db.query("UPDATE data_exports SET expires_at = now() - interval '1 minute' WHERE id = $1", [id]));
  await assert.rejects(lib.data.exportFile(org, id), statusOf(GONE));
  assert.ok(m.doc);
});

/** Add an injury case and a letter to a matter. */
async function addCase(m: { matter: string; vault: string; doc: string }): Promise<string> {
  return lib.db.withOrg(org, async (db) => {
    await db.query("INSERT INTO injury_cases (org_id, matter_id, vault_id, incident, insurer, policy_limit, sol_date) VALUES ($1, $2, $3, 'Hit at a red light', 'Harbor Mutual', 100000, '2030-01-31')", [org, m.matter, m.vault]);
    await db.query(
      "INSERT INTO facts (org_id, vault_id, document_id, kind, provider, amount, happened_on, description, quote, page) VALUES ($1, $2, $3, 'bill', 'Mercy General', 1250, '2026-03-14', 'Emergency room bill', 'total due $1,250.00', 2)",
      [org, m.vault, m.doc],
    );
    const d = (await db.query<{ id: string }>("INSERT INTO demands (org_id, matter_id, amount) VALUES ($1, $2, 85000) RETURNING id", [org, m.matter])).rows[0].id;
    await db.query(
      `INSERT INTO demand_sections (org_id, demand_id, key, title, position, body, status, sources) VALUES
        ($1, $2, 'treatment', 'Injuries and treatment', 1, 'She was hurt [1].', 'approved', $3), ($1, $2, 'demand', 'Demand', 4, '', 'empty', '[]')`,
      [org, d, JSON.stringify([{ documentId: m.doc, filename: "er.txt", version: 1, page: 2, quote: "cervical strain" }])],
    );
    return d;
  });
}

test("retention clears injury cases and letters", opts, async () => {
  const m = await makeMatter("Old injury", OLD_DAYS);
  const demand = await addCase(m);
  await lib.data.setRetention(org, owner, RETENTION_DAYS);
  await lib.data.runRetention(org);
  await lib.data.setRetention(org, owner, null);
  const left = await lib.db.withOrg(org, async (db) => ({
    matters: (await db.query("SELECT 1 FROM matters WHERE id = $1 AND purged_at IS NOT NULL", [m.matter])).rows.length,
    cases: (await db.query("SELECT 1 FROM injury_cases WHERE matter_id = $1", [m.matter])).rows.length,
    demands: (await db.query("SELECT 1 FROM demands WHERE matter_id = $1", [m.matter])).rows.length,
    sections: (await db.query("SELECT 1 FROM demand_sections WHERE demand_id = $1", [demand])).rows.length,
  }));
  assert.deepEqual(left, { matters: 1, cases: 0, demands: 0, sections: 0 });
});

test("the firm export includes cases, facts and letters", opts, async () => {
  await addCase(await makeMatter("Reyes / Coastal", null));
  const id = await lib.data.requestExport(org, owner);
  await lib.data.buildExport(org, id);
  const zip = await JSZip.loadAsync((await lib.data.exportFile(org, id)).data);
  const read = async (name: string) => (await zip.file(name)?.async("string")) ?? "";
  assert.match(await read("injury cases.csv"), /Reyes \/ Coastal.*Harbor Mutual.*100000\.00.*2030-01-31.*85000\.00/);
  assert.match(await read("facts.csv"), /2026-03-14.*bill.*Emergency room bill.*Mercy General.*1250\.00.*Reyes \/ Coastal lease\.txt/);
  const letter = zip.file(/^demand letters\/Reyes.*Coastal\.md$/)[0];
  assert.ok(letter, "one letter per matter");
  const text = await letter.async("string");
  assert.match(text, /## Injuries and treatment \(approved\)\n\nShe was hurt \[1\]\./);
  assert.match(text, /\[1\] er\.txt, page 2: “cervical strain”/);
  assert.match(await read("README.txt"), /facts\.csv/);
});

test("audit search filters by person and date, and keeps names after the person is removed", opts, async () => {
  await lib.db.withOrg(org, async (db) => {
    const { audit } = await import("../lib/audit");
    await audit(db, org, member, "document.viewed", "memo.docx");
    await db.query("INSERT INTO audit_events (org_id, user_id, action, target, actor, created_at) VALUES ($1, $2, 'document.viewed', 'old.docx', 'Max Member', now() - interval '60 days')", [org, member]);
  });
  const today = new Date().toISOString().slice(0, "yyyy-mm-dd".length);
  const monthAgo = new Date(Date.now() - RETENTION_DAYS * DAY_MS).toISOString().slice(0, "yyyy-mm-dd".length);
  const hits = await lib.search.searchAudit(org, owner, { user: member, action: "", matter: "", from: monthAgo, to: today });
  assert.deepEqual(hits.map((e) => `${e.actor}:${e.target}`), ["Max Member:memo.docx"]);
  await lib.db.query("UPDATE users SET name = '' WHERE id = $1", [member]);
  const again = await lib.search.searchAudit(org, owner, { user: member, action: "document.", matter: "", from: "", to: "" });
  assert.ok(again.every((e) => e.actor === "Max Member"), "the stored name is used when the account has none");
  await lib.db.query("UPDATE users SET name = 'Max Member' WHERE id = $1", [member]);
  assert.deepEqual(lib.search.auditFilter({ user: "nope", from: "2026-02-31", to: "2026-03-01", action: " x " }), {
    user: "",
    action: "x",
    matter: "",
    from: "",
    to: "2026-03-01",
  });
});

test("the audit filter lists each action the firm has, once, and nobody else's", opts, async () => {
  const actions = await lib.search.auditActions(org);
  assert.ok(actions.includes("matter.hold"), actions.join());
  assert.deepEqual(actions, Array.from(new Set(actions)).sort());
  assert.deepEqual(await lib.search.auditActions(randomUUID()), []);
});

test("usage per person matches the tokens counted", opts, async () => {
  await lib.usage.inOrg(org, () => lib.usage.trackUsage({ input_tokens: TOKENS_IN, output_tokens: TOKENS_OUT }), member);
  await lib.usage.inOrg(org, () => lib.usage.trackUsage({ input_tokens: TOKENS_IN, output_tokens: TOKENS_OUT }), member);
  const people = await lib.usage.usageByPerson(org);
  const max = people.find((p) => p.user_id === member);
  assert.equal(max?.tokens, (TOKENS_IN + TOKENS_OUT) * CALLS);
  assert.equal(max?.calls, CALLS);
  assert.equal(people[0].user_id, member, "busiest first");
});

test("feature switches: paths map to switches and turned-off features are refused", opts, async () => {
  assert.equal(lib.orgs.switchForPath("/api/spaces/abc/items"), "spaces");
  assert.equal(lib.orgs.switchForPath("/api/guest/ask"), "spaces");
  assert.equal(lib.orgs.switchForPath("/api/word/token"), "addin");
  assert.equal(lib.orgs.switchForPath("/api/connections"), "connectors");
  assert.equal(lib.orgs.switchForPath("/api/spacesuit"), null);
  assert.equal(lib.orgs.switchForPath("/api/chats"), null);
  ["/api/vaults/v1/import", "/api/vaults/v1/import-app", "/api/matters/m1/dms", "/api/dms-links/l1/check", "/api/documents/d1/save-to-dms", "/api/inbox/check"].forEach((p) =>
    assert.equal(lib.orgs.switchForPath(p), "connectors", p),
  );
  ["/api/vaults/v1", "/api/vaults/v1/imports", "/api/documents/d1", "/api/matters/m1", "/api/inbox"].forEach((p) => assert.equal(lib.orgs.switchForPath(p), null, p));
  const settings = await lib.orgs.getFirmSettings(org);
  await lib.orgs.setFirmSettings(org, owner, { ...settings, spaces: false });
  await assert.rejects(lib.orgs.assertSwitchOn(org, new Request("http://x/api/spaces")), statusOf(FORBIDDEN));
  await lib.orgs.assertSwitchOn(org, new Request("http://x/api/vaults"));
  await lib.orgs.setFirmSettings(org, owner, { ...settings, spaces: true });
  await lib.orgs.assertSwitchOn(org, new Request("http://x/api/spaces"));
});

test("the nightly cleanup removes export files after their 24 hours", opts, async () => {
  const [old, fresh] = [`org/${org}/exports/old.zip`, `org/${org}/exports/new.zip`];
  await Promise.all([old, fresh].map((k) => lib.storage.putFile(k, Buffer.from("zip"))));
  await lib.db.withOrg(org, (db) =>
    db.query(
      "INSERT INTO data_exports (org_id, requested_by, status, storage_key, expires_at) VALUES ($1, $2, 'ready', $3, now() - interval '5 days'), ($1, $2, 'ready', $4, now() + interval '5 hours')",
      [org, owner, old, fresh],
    ),
  );
  await lib.data.nightlyCleanup();
  assert.equal(await lib.storage.fileSize(old), null);
  assert.ok(await lib.storage.fileSize(fresh));
  const keys = await lib.db.withOrg(org, (db) => db.query<{ storage_key: string }>("SELECT storage_key FROM data_exports WHERE storage_key = ANY($1)", [[old, fresh]]));
  assert.deepEqual(keys.rows.map((r) => r.storage_key), [fresh]);
});

test("the audit log leaves out matters the reader is walled off from", opts, async () => {
  const { audit } = await import("../lib/audit");
  const secret = await makeMatter("Falcon", null);
  const open = await makeMatter("Heron", null);
  const [goneVault, goneDoc] = [randomUUID(), randomUUID()];
  await lib.db.withOrg(org, async (db) => {
    const add = (action: string, target: string, detail: Record<string, unknown> = {}) => audit(db, org, owner, action, target, detail);
    await add("wtest.matter", "Falcon", { matterId: secret.matter });
    await add("wtest.file", "lease.txt", { documentId: secret.doc });
    await add("wtest.files", "2 files", { documentIds: [open.doc, secret.doc] });
    await add("wtest.vault", "Renamed since", { vaultId: secret.vault });
    await add("wtest.name_only", "Falcon table");
    await add("wtest.in_detail", "", { note: "moved from Falcon" });
    // A Vault and its file that were deleted later. Only older events tie them to the matter.
    await add("wtest.vault_made", "Old box", { vaultId: goneVault, matterId: secret.matter });
    await add("wtest.file_added", "plan.txt", { documentId: goneDoc, vaultId: goneVault });
    await add("wtest.file_gone", "plan.txt", { documentId: goneDoc });
    await add("wtest.open", "Heron", { matterId: open.matter, userId: member });
    await add("wtest.open_file", "Heron lease.txt", { documentId: open.doc });
    await add("wtest.person", "Max", { userId: member });
    await add("wtest.wall", "Falcon", { matterId: secret.matter, userId: member });
    await db.query("INSERT INTO walls (org_id, matter_id, user_id) VALUES ($1, $2, $3)", [org, secret.matter, member]);
  });
  const find = async (viewer: string, over: Partial<Parameters<typeof lib.search.searchAudit>[2]> = {}, forExport = false) =>
    (await lib.search.searchAudit(org, viewer, { user: "", action: "wtest.", matter: "", from: "", to: "", ...over }, forExport)).map((e) => e.action).sort();
  const seen = ["wtest.open", "wtest.open_file", "wtest.person"];
  assert.deepEqual(await find(member), seen);
  assert.deepEqual(await find(member, {}, true), seen, "the CSV too");
  assert.deepEqual(await find(member, { matter: secret.matter }), []);
  assert.equal((await find(owner)).length, 13, "others see it all");
  const names = async (viewer: string) => (await lib.search.auditMatters(org, viewer)).map((m) => m.name);
  assert.ok(!(await names(member)).includes("Falcon"));
  assert.ok((await names(owner)).includes("Falcon"));
  assert.deepEqual([await lib.search.auditHides(org, member), await lib.search.auditHides(org, owner)], [true, false]);
});

test("closing the firm: name check, read-only, undo, then everything is deleted after 30 days", opts, async () => {
  await assert.rejects(lib.data.closeFirm(org, owner, "Wrong name"), statusOf(BAD_REQUEST));
  const when = await lib.data.closeFirm(org, owner, "Data firm");
  assert.ok(Math.abs(when.getTime() - Date.now() - CLOSE_DAYS * DAY_MS) < DAY_MS);
  await assert.rejects(lib.billing.assertWritable(org), statusOf(LOCKED));
  await lib.data.undoClose(org, owner);
  await lib.billing.assertWritable(org);

  const m = await makeMatter("Last", null);
  await lib.db.withOrg(org, (db) => lib.matters.setHold(db, org, owner, m.matter, true, "Still held"));
  await lib.data.closeFirm(org, owner, "Data firm");
  await lib.db.query("UPDATE organizations SET delete_after = now() - interval '1 minute' WHERE id = $1", [org]);
  const other = randomUUID();
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Other firm')", [other]);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner')", [other, member]);
  await lib.data.nightlyCleanup();

  const tables = await lib.db.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.columns WHERE column_name = 'org_id' AND table_schema = 'public'",
  );
  const counts = await Promise.all(
    tables.map(async (t) => {
      const r = await lib.db.withOrg(org, (db) => db.query<{ n: string }>(`SELECT count(*) AS n FROM ${t.table_name} WHERE org_id = $1`, [org]));
      return `${t.table_name}:${r.rows[0].n}`;
    }),
  );
  assert.deepEqual(counts.filter((c) => !c.endsWith(":0")), [], "no rows left for the firm");
  assert.equal((await lib.db.query("SELECT 1 FROM organizations WHERE id = $1", [org])).length, 0);
  assert.deepEqual(await lib.storage.listFiles(`org/${org}/`), []);
  assert.equal((await lib.db.query("SELECT 1 FROM users WHERE id = $1", [owner])).length, 0, "the owner had no other firm");
  assert.equal((await lib.db.query("SELECT 1 FROM users WHERE id = $1", [member])).length, 1, "a person in another firm stays");
  await lib.db.query("DELETE FROM organizations WHERE id = $1", [other]);
});
