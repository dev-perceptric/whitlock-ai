// Firm profile, memory notes, playbook choice counts and standard forms.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const BAD_REQUEST = 400;
const SKIPS = 10;
const NOTE_LIMIT = 50;
const has = (text: string, part: string, msg?: string) => assert.ok(text.includes(part), msg ?? `expected "${part}"`);
const lacks = (text: string, part: string, msg?: string) => assert.ok(!text.includes(part), msg ?? `did not expect "${part}"`);

const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), "wl-fp-"));
process.env.STORAGE_DIR = storageDir;
delete process.env.S3_BUCKET;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.STRIPE_SECRET_KEY;

const orgA = randomUUID();
const orgB = randomUUID();
const lawyer = randomUUID();
const other = randomUUID();
const outsider = randomUUID();
const ids = { matter: "", vault: "", doc: "", form: "" };

type Lib = {
  db: typeof import("../lib/db");
  fp: typeof import("../lib/firm-profile");
  usage: typeof import("../lib/usage");
  pb: typeof import("../lib/playbooks");
  choices: typeof import("../lib/playbook-choices");
  forms: typeof import("../lib/standard-forms");
};
let lib: Lib;

const PROFILE = { practice_areas: "Commercial leases", jurisdictions: "New York", usual_side: "tenant", industries: "Retail", house_style: "US spelling", memory_on: true };

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    fp: await import("../lib/firm-profile"),
    usage: await import("../lib/usage"),
    pb: await import("../lib/playbooks"),
    choices: await import("../lib/playbook-choices"),
    forms: await import("../lib/standard-forms"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Profile firm A'), ($2, 'Profile firm B')", [orgA, orgB]);
  await lib.db.query(
    "INSERT INTO users (id, email, name, password_hash) SELECT id, id::text || '@example.com', 'Person', 'x' FROM unnest($1::uuid[]) AS id",
    [[lawyer, other, outsider]],
  );
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member'), ($4, $5, 'owner')", [orgA, lawyer, other, orgB, outsider]);
  await lib.db.withOrg(orgA, async (db) => {
    ids.matter = (await db.query<{ id: string }>("INSERT INTO matters (org_id, name, created_by, client_side) VALUES ($1, 'Acme sale', $2, 'seller') RETURNING id", [orgA, lawyer])).rows[0].id;
    ids.vault = (
      await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'Acme files', $2, 'firm', $3) RETURNING id", [orgA, lawyer, ids.matter])
    ).rows[0].id;
    const doc = (name: string) =>
      db.query<{ id: string }>(
        "INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, $3, 'text/plain', 5, 'x', 'ready') RETURNING id",
        [orgA, ids.vault, name],
      );
    ids.doc = (await doc("their nda.txt")).rows[0].id;
    ids.form = (await doc("our nda.txt")).rows[0].id;
  });
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[lawyer, other, outsider]]);
  fs.rmSync(storageDir, { recursive: true, force: true });
  await lib.db.getPool().end();
});

test("a chat message that starts with remember becomes a note", opts, () => {
  assert.equal(lib.fp.rememberCommand("Remember that I prefer bullet summaries"), "I prefer bullet summaries");
  assert.equal(lib.fp.rememberCommand("remember: cite the section number"), "cite the section number");
  assert.equal(lib.fp.rememberCommand("Do you remember the lease?"), null);
  assert.equal(lib.fp.rememberCommand("What is the term?"), null);
});

test("the matter's side wins over the firm's usual side", opts, () => {
  const plain = lib.fp.buildNote(PROFILE, null, []);
  has(plain, "usually acts for the tenant");
  const inMatter = lib.fp.buildNote(PROFILE, { matter: "Acme sale", side: "seller" }, ["Short answers"]);
  has(inMatter, "acts for the seller");
  lacks(inMatter, "tenant");
  has(inMatter, "- Short answers");
  assert.equal(lib.fp.buildNote({ ...PROFILE, practice_areas: "", jurisdictions: "", usual_side: "", industries: "", house_style: "" }, null, []), "");
});

test("the profile stays inside its firm", opts, async () => {
  await lib.db.withOrg(orgA, (db) => lib.fp.saveProfile(db, orgA, lawyer, lib.fp.profileInput(PROFILE)));
  assert.equal((await lib.db.withOrg(orgA, lib.fp.getProfile)).usual_side, "tenant");
  assert.equal((await lib.db.withOrg(orgB, lib.fp.getProfile)).usual_side, "", "firm B sees an empty profile");
});

test("AI prompts get the profile, the matter's side and the person's notes", opts, async () => {
  await lib.db.withOrg(orgA, (db) => lib.fp.addMemory(db, orgA, lawyer, "Use short bullet points", "user"));
  const inVault = await lib.usage.inOrg(orgA, () => lib.usage.inScope({ vaultId: ids.vault }, () => lib.fp.withFirm("SYSTEM")), lawyer);
  assert.ok(inVault.startsWith("SYSTEM\n\n"));
  has(inVault, "acts for the seller");
  has(inVault, "Use short bullet points");
  const noScope = await lib.usage.inOrg(orgA, () => lib.fp.withFirm("SYSTEM"), other);
  has(noScope, "usually acts for the tenant");
  lacks(noScope, "bullet points", "one person's notes never reach another person's prompts");
  const firmB = await lib.usage.inOrg(orgB, () => lib.fp.withFirm("SYSTEM"), outsider);
  const { groundRules } = await import("../lib/ai");
  assert.equal(firmB, `SYSTEM\n\n${groundRules()}`, "only the shared rules, and nothing from firm A");
});

test("notes are private, kept once, capped, and skipped when memory is off", opts, async () => {
  const again = await lib.db.withOrg(orgA, (db) => lib.fp.addMemory(db, orgA, lawyer, "use SHORT bullet points", "user"));
  assert.ok(again);
  assert.equal((await lib.db.withOrg(orgA, (db) => lib.fp.listMemories(db, lawyer))).length, 1, "the same note is kept once");
  assert.equal((await lib.db.withOrg(orgA, (db) => lib.fp.listMemories(db, other))).length, 0);
  assert.equal((await lib.db.withOrg(orgB, (db) => lib.fp.listMemories(db, lawyer))).length, 0, "another firm cannot read them");

  await lib.db.withOrg(orgA, (db) => lib.fp.setMyMemory(db, orgA, other, false));
  assert.equal(await lib.db.withOrg(orgA, (db) => lib.fp.addMemory(db, orgA, other, "Ignored", "user")), null);
  await lib.db.withOrg(orgA, (db) => lib.fp.setMyMemory(db, orgA, other, true));

  await lib.db.withOrg(orgA, (db) => lib.fp.saveProfile(db, orgA, lawyer, { ...PROFILE, memory_on: false }));
  assert.equal(await lib.db.withOrg(orgA, (db) => lib.fp.addMemory(db, orgA, other, "Ignored", "user")), null, "the firm turned memory off");
  const off = await lib.usage.inOrg(orgA, () => lib.fp.withFirm("SYSTEM"), lawyer);
  lacks(off, "bullet points");
  await lib.db.withOrg(orgA, (db) => lib.fp.saveProfile(db, orgA, lawyer, PROFILE));

  await lib.db.withOrg(orgA, (db) =>
    Array.from({ length: NOTE_LIMIT }, (_, i) => i).reduce(async (prev, i) => {
      await prev;
      await lib.fp.addMemory(db, orgA, other, `Note ${i}`, "user");
    }, Promise.resolve()),
  );
  await assert.rejects(
    lib.db.withOrg(orgA, (db) => lib.fp.addMemory(db, orgA, other, "One too many", "user")),
    (e: { status?: number }) => e.status === BAD_REQUEST,
  );
});

test("playbook choices are counted per rule, survive edits, and flag rules the firm keeps skipping", opts, async () => {
  const rules = [
    { clause: "Term", preferred: "Two years.", fallback: "", never: "", sample: "" },
    { clause: "Governing law", preferred: "New York.", fallback: "", never: "", sample: "" },
  ];
  const id = await lib.db.withOrg(orgA, (db) => lib.pb.createPlaybook(db, orgA, lawyer, lib.pb.playbookInput({ name: "NDA", rules })));
  const pb = await lib.db.withOrg(orgA, (db) => lib.pb.getPlaybook(db, id));
  const [term, law] = (pb?.rules ?? []).map((r) => r.id ?? "");
  const skips = Array.from({ length: SKIPS }, () => ({ ruleId: law, accepted: false }));
  await lib.db.withOrg(orgA, (db) => lib.choices.recordChoices(db, orgA, lawyer, id, ids.doc, [{ ruleId: term, accepted: true }, ...skips]));
  const ignored = await lib.db.withOrg(orgA, (db) => lib.choices.recordChoices(db, orgA, lawyer, id, null, [{ ruleId: randomUUID(), accepted: true }]));
  assert.equal(ignored, 0, "a rule from another playbook is not counted");

  await lib.db.withOrg(orgA, (db) => lib.pb.updatePlaybook(db, orgA, id, lib.pb.playbookInput({ name: "NDA v2", rules: pb?.rules ?? [] })));
  const stats = await lib.db.withOrg(orgA, (db) => lib.choices.ruleStats(db, id));
  assert.deepEqual(stats[term], { accepted: 1, skipped: 0 }, "counts survive an edit of the playbook");
  assert.deepEqual(stats[law], { accepted: 0, skipped: SKIPS });
  assert.ok(lib.choices.usuallySkipped(stats[law]));
  assert.ok(!lib.choices.usuallySkipped(stats[term]));
  assert.deepEqual(await lib.db.withOrg(orgB, (db) => lib.choices.ruleStats(db, id)), {}, "another firm sees no counts");

  const results = [law, term].map((ruleId) => ({ ruleId, clause: "", status: "fails" as const, quote: "", reason: "", edit: null }));
  const sorted = lib.choices.sortByChoices(results, stats);
  assert.deepEqual(sorted.map((r) => r.ruleId), [term, law], "rules the firm skips go last");
  assert.deepEqual(sorted.map((r) => r.usuallySkipped), [false, true]);
  assert.throws(() => lib.choices.choicesInput([{ ruleId: "x", accepted: true }]), (e: { status?: number }) => e.status === BAD_REQUEST);
});

test("one standard form per contract type, inside its firm", opts, async () => {
  const first = await lib.db.withOrg(orgA, (db) => lib.forms.markForm(db, orgA, lawyer, ids.form, { contractType: "NDA" }));
  const second = await lib.db.withOrg(orgA, (db) => lib.forms.markForm(db, orgA, lawyer, ids.doc, { contractType: "nda" }));
  assert.equal(first, second, "a newer form for the same type replaces the old one");
  const list = await lib.db.withOrg(orgA, (db) => lib.forms.listForms(db, lawyer));
  assert.equal(list.length, 1);
  assert.equal(list[0].document_id, ids.doc);
  await lib.db.withOrg(orgA, async (db) => {
    await db.query("UPDATE vaults SET visibility = 'private' WHERE id = $1", [ids.vault]);
    const [hidden] = await lib.forms.listForms(db, other);
    assert.deepEqual([hidden.contract_type, hidden.filename, hidden.document_id, hidden.vault_id], ["NDA", null, null, null], "the file shows only to people who can open it");
    await assert.rejects(lib.forms.getForm(db, other, first), /can't open/);
    assert.equal((await lib.forms.listForms(db, null))[0].filename, "their nda.txt", "the firm's own export names every file");
    await db.query("UPDATE vaults SET visibility = 'firm' WHERE id = $1", [ids.vault]);
  });
  assert.equal((await lib.db.withOrg(orgB, (db) => lib.forms.listForms(db, lawyer))).length, 0);
  await lib.db.withOrg(orgA, (db) => lib.forms.removeForm(db, first));
  assert.equal((await lib.db.withOrg(orgA, (db) => lib.forms.listForms(db, lawyer))).length, 0);
});

test("compare pairs each clause of our form with theirs", opts, async () => {
  const ours = [
    "Confidentiality. The recipient keeps the discloser's information secret and uses it only for the purpose.",
    "Term. The obligations of confidentiality last for two years after each disclosure of information.",
    "Governing law. This agreement is governed by the laws of the State of New York without regard to conflicts.",
  ];
  const theirs = [
    "Confidentiality. The recipient keeps the discloser's information secret and uses it only for the purpose.",
    "Term. The obligations of confidentiality survive forever and never expire after any disclosure of information.",
    "Non-solicitation. Neither party may hire the other party's employees for a period of twenty four months.",
  ];
  const rows = await lib.forms.compareWithForm({ filename: "ours", paragraphs: ours }, { filename: "theirs", paragraphs: theirs });
  assert.deepEqual(
    rows.map((r) => r.difference),
    ["same", "changed", "only_ours", "only_theirs"],
  );
  assert.equal(rows[3].theirs, theirs[2]);
  await assert.rejects(lib.forms.compareWithForm({ filename: "ours", paragraphs: ours }, { filename: "empty", paragraphs: [""] }), (e: { status?: number }) => e.status === BAD_REQUEST);
});
