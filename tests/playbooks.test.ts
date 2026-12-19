// Playbooks: firm separation, who can change them, checking a contract, fixes as tracked changes, legal hold and export.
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
const BAD_REQUEST = 400;
const HOLD_CODE = "WL001";
const TOO_MANY_RULES = 41;

const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), "wl-pb-"));
process.env.STORAGE_DIR = storageDir;
delete process.env.S3_BUCKET;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.STRIPE_SECRET_KEY;

const orgA = randomUUID();
const orgB = randomUUID();
const owner = randomUUID();
const member = randomUUID();
const editor = randomUUID();
const outsider = randomUUID();

type Lib = {
  db: typeof import("../lib/db");
  pb: typeof import("../lib/playbooks");
  ai: typeof import("../lib/playbook-ai");
  redline: typeof import("../lib/redline");
  docx: typeof import("../lib/docx");
  matters: typeof import("../lib/matters");
  data: typeof import("../lib/data-controls");
};
let lib: Lib;

const NDA = [
  "# Mutual NDA",
  "",
  "1. Term. The obligations of confidentiality survive in perpetuity and never expire.",
  "",
  "2. Governing law. This agreement is governed by the laws of Delaware.",
  "",
  "3. Remedies. Each party may seek an injunction.",
].join("\n");

const RULES = [
  {
    clause: "Term of confidentiality",
    preferred: "Two years after each disclosure.",
    fallback: "Up to three years.",
    never: "Obligations in perpetuity.",
    sample: "The obligations of confidentiality last for two (2) years after each disclosure.",
  },
  { clause: "Governing law", preferred: "New York or Delaware law.", fallback: "", never: "", sample: "" },
  { clause: "Non-solicitation", preferred: "No non-solicit.", fallback: "12 months, employees only.", never: "", sample: "" },
];

const ctxOf = (userId: string, role: "owner" | "admin" | "member", orgId = orgA) =>
  ({ user: { id: userId, email: "", name: "" }, org: { id: orgId, name: "" }, role }) as unknown as import("../lib/auth").OrgContext;

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    pb: await import("../lib/playbooks"),
    ai: await import("../lib/playbook-ai"),
    redline: await import("../lib/redline"),
    docx: await import("../lib/docx"),
    matters: await import("../lib/matters"),
    data: await import("../lib/data-controls"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Playbook firm A'), ($2, 'Playbook firm B')", [orgA, orgB]);
  const people = [owner, member, editor, outsider];
  await lib.db.query(
    "INSERT INTO users (id, email, name, password_hash) SELECT id, id::text || '@example.com', 'Person', 'x' FROM unnest($1::uuid[]) AS id",
    [people],
  );
  await lib.db.query(
    "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member'), ($1, $4, 'member'), ($5, $6, 'owner')",
    [orgA, owner, member, editor, orgB, outsider],
  );
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[owner, member, editor, outsider]]);
  fs.rmSync(storageDir, { recursive: true, force: true });
  await lib.db.getPool().end();
});

test("playbooks stay inside their firm, and editors from other firms are dropped", opts, async () => {
  const input = lib.pb.playbookInput({ name: "NDA playbook", contractType: "NDA", rules: RULES, editors: [editor, outsider] });
  const id = await lib.db.withOrg(orgA, (db) => lib.pb.createPlaybook(db, orgA, member, input));
  const mine = await lib.db.withOrg(orgA, (db) => lib.pb.getPlaybook(db, id));
  assert.equal(mine?.rules.length, RULES.length);
  assert.deepEqual(mine?.rules.map((r) => r.clause), RULES.map((r) => r.clause), "rules keep their order");
  assert.deepEqual(mine?.editors, [editor], "a person from another firm cannot be an editor");
  assert.equal(await lib.db.withOrg(orgB, (db) => lib.pb.getPlaybook(db, id)), null, "firm B cannot see it");
  assert.equal((await lib.db.withOrg(orgB, lib.pb.listPlaybooks)).length, 0);
});

test("admins, the author and picked editors can change a playbook; others only use it", opts, async () => {
  const pb = { created_by: member, editors: [editor] };
  assert.ok(lib.pb.canEditPlaybook(ctxOf(owner, "owner"), pb));
  assert.ok(lib.pb.canEditPlaybook(ctxOf(member, "member"), pb));
  assert.ok(lib.pb.canEditPlaybook(ctxOf(editor, "member"), pb));
  assert.ok(!lib.pb.canEditPlaybook(ctxOf(randomUUID(), "member"), pb));
});

test("playbook input needs a name, at least one rule, a position on each rule, and at most 40 rules", opts, () => {
  const bad = (e: { status?: number }) => e.status === BAD_REQUEST;
  assert.throws(() => lib.pb.playbookInput({ name: "X", rules: [] }), bad);
  assert.throws(() => lib.pb.playbookInput({ name: "X", rules: [{ clause: "Term" }] }), bad);
  assert.throws(() => lib.pb.playbookInput({ name: "", rules: RULES }), bad);
  assert.throws(() => lib.pb.playbookInput({ name: "X", rules: Array.from({ length: TOO_MANY_RULES }, () => RULES[0]) }), bad);
});

test("a check flags the failing clause, and its fix becomes a tracked change in Word", opts, async () => {
  const file = await lib.docx.markdownToDocx(NDA, "NDA");
  const paragraphs = await lib.redline.docxParagraphs(file);
  const results = await lib.ai.reviewDocument(
    RULES.map((r, i) => ({ ...r, id: `r${i}` })),
    "nda.docx",
    paragraphs,
  );
  assert.deepEqual(
    results.map((r) => r.status),
    ["fails", "meets", "missing"],
  );
  const fix = results[0].edit;
  assert.ok(fix?.found, "the fix points at text in the document");
  const { file: out, applied } = await lib.redline.applyRedline(file, [fix]);
  assert.deepEqual(applied, [true]);
  const xml = await (await JSZip.loadAsync(out)).file("word/document.xml")?.async("string");
  assert.ok(xml?.includes("<w:del "), "old wording is a tracked deletion");
  assert.ok(xml?.includes("two (2) years"), "the sample wording is inserted");
});

test("a saved check is kept with its document, blocked by legal hold, and in the export", opts, async () => {
  const matter = randomUUID();
  const vault = randomUUID();
  const doc = randomUUID();
  await lib.db.withOrg(orgA, async (db) => {
    await db.query("INSERT INTO matters (id, org_id, name) VALUES ($1, $2, 'Held deal')", [matter, orgA]);
    await db.query("INSERT INTO vaults (id, org_id, name, created_by, matter_id) VALUES ($1, $2, 'Deal room', $3, $4)", [vault, orgA, owner, matter]);
    await db.query(
      "INSERT INTO documents (id, org_id, vault_id, filename, mime_type, size_bytes, storage_key, status, created_by) VALUES ($1, $2, $3, 'nda.docx', 'text/plain', 5, $4, 'ready', $5)",
      [doc, orgA, vault, `org/${orgA}/${doc}`, owner],
    );
  });
  const { getFile, putFile } = await import("../lib/storage");
  await putFile(`org/${orgA}/${doc}`, Buffer.from("NDA text"));
  const pbId = await lib.db.withOrg(orgA, (db) => lib.pb.createPlaybook(db, orgA, owner, lib.pb.playbookInput({ name: "Export me", rules: RULES })));
  const result = { ruleId: "r0", clause: "Term of confidentiality", status: "fails" as const, quote: "in perpetuity", reason: "Too long.", edit: null };
  await lib.db.withOrg(orgA, (db) => lib.pb.saveReview(db, orgA, owner, { id: pbId, name: "Export me" }, doc, [result]));
  const kept = await lib.db.withOrg(orgA, (db) => lib.pb.latestReviews(db, doc));
  assert.equal(kept[0].results[0].status, "fails");

  await lib.db.withOrg(orgA, (db) => lib.matters.setHold(db, orgA, owner, matter, true, "Litigation"));
  await assert.rejects(
    lib.db.withOrg(orgA, (db) => db.query("DELETE FROM playbook_reviews WHERE document_id = $1", [doc])),
    (e: { code?: string }) => e.code === HOLD_CODE,
  );
  await lib.db.withOrg(orgA, (db) => lib.matters.setHold(db, orgA, owner, matter, false, ""));

  const exportId = await lib.data.requestExport(orgA, owner);
  await lib.data.buildExport(orgA, exportId);
  const row = await lib.db.withOrg(orgA, async (db) => (await db.query<{ storage_key: string }>("SELECT storage_key FROM data_exports WHERE id = $1", [exportId])).rows[0]);
  const zip = await JSZip.loadAsync(await getFile(row.storage_key));
  const names = Object.keys(zip.files);
  assert.ok(names.includes("playbooks/Export me.md"), "the playbook is exported");
  assert.ok(names.some((n) => n.startsWith("playbook checks/Deal room/")), "the check is exported");
});
