// One-click full review: proofread, risks and playbook in one list, the Word issues list, and small tracked changes.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;

const orgA = randomUUID();
const orgB = randomUUID();
const lawyer = randomUUID();
const PLANTED = fs.readFileSync(path.join(process.cwd(), "tests/fixtures/msa-planted.txt"), "utf8").split("\n");
const PLANTED_ERRORS = 8;
const CLEAN = [
  "MUTUAL NON-DISCLOSURE AGREEMENT",
  'This agreement is made between Acme Corp ("Acme") and Brightline LLC ("Brightline").',
  "1. Term. This agreement lasts for two (2) years from the effective date.",
  "2. Governing law. This agreement is governed by the laws of the State of Delaware, as set out in Section 1.",
  "3. Remedies. Acme and Brightline may each seek an injunction.",
];

type Lib = {
  db: typeof import("../lib/db");
  proof: typeof import("../lib/proofread");
  narrow: typeof import("../lib/narrow-edit");
  full: typeof import("../lib/full-review");
  pb: typeof import("../lib/playbooks");
  list: typeof import("../lib/issues-list");
};
let lib: Lib;

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    proof: await import("../lib/proofread"),
    narrow: await import("../lib/narrow-edit"),
    full: await import("../lib/full-review"),
    pb: await import("../lib/playbooks"),
    list: await import("../lib/issues-list"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Review firm A'), ($2, 'Review firm B')", [orgA, orgB]);
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1::uuid, $1::text || '@example.com', 'Lee', 'x')", [lawyer]);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner')", [orgA, lawyer]);
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = $1", [lawyer]);
  await lib.db.getPool().end();
});

test("the proofread finds all 8 planted errors, each with its paragraph", opts, () => {
  const found = lib.proof.proofread(PLANTED);
  assert.equal(found.length, PLANTED_ERRORS, found.map((f) => f.message).join("\n"));
  const kinds = new Set(found.map((f) => f.kind));
  assert.deepEqual([...kinds].sort(), [...lib.proof.PROOF_KINDS].sort(), "every kind of check fires once or more");
  const has = (part: string) => assert.ok(found.some((f) => f.message.includes(part)), `expected "${part}"`);
  has('"Deliverables" is defined but never used');
  has('"Service Levels"');
  has("Section 9 does not exist");
  has('"ten (12)"');
  has('"Acme Corp" is called "Acme"');
  has('"Brightlne" looks like a misspelling of "Brightline"');
  has("Schedule 1 is referred to but not attached");
  has("6 is missing");
  assert.ok(found.every((f) => PLANTED[f.paragraph].includes(f.quote)), "each quote is in its paragraph");
  assert.deepEqual(found.find((f) => f.kind === "number_mismatch")?.edit, { find: "ten (12)", replace: "ten (10)" });
});

test("a clean contract has no proofreading issues", opts, () => {
  assert.deepEqual(lib.proof.proofread(CLEAN), []);
});

test("number words and edit distance", opts, () => {
  const THIRTY_ONE = 31;
  const ONE_HUNDRED = 100;
  assert.equal(lib.proof.wordsToNumber("thirty-one"), THIRTY_ONE);
  assert.equal(lib.proof.wordsToNumber("one hundred"), ONE_HUNDRED);
  assert.equal(lib.proof.wordsToNumber("within"), null);
  assert.equal(lib.proof.distance("Brightline", "Brightlne"), 1);
});

test("a tracked change touches only the words that change", opts, () => {
  assert.deepEqual(lib.narrow.narrowEdit("within thirty (30) days of notice", "within ten (10) days of notice"), { find: "thirty (30)", replace: "ten (10)" });
  assert.deepEqual(lib.narrow.narrowEdit("survive in perpetuity", "survive for two years"), { find: "in perpetuity", replace: "for two years" });
  assert.deepEqual(lib.narrow.narrowEdit("the Seller", "the Seller and its affiliates"), { find: "the Seller", replace: "the Seller and its affiliates" }, "a pure insertion keeps the whole span");
});

test("a full review merges playbook, risks and proofread, most serious first, with the playbook picked by contract type", opts, async () => {
  const rules = [{ clause: "Liability", preferred: "Capped at fees paid.", fallback: "", never: "indirect loss", sample: "" }];
  await lib.db.withOrg(orgA, (db) => lib.pb.createPlaybook(db, orgA, lawyer, lib.pb.playbookInput({ name: "MSA playbook", contractType: "Master Services", rules })));
  const paragraphs = [...PLANTED, "Brightline will indemnify Acme against any and all claims."];
  const pb = await lib.db.withOrg(orgA, (db) => lib.full.pickPlaybook(db, null, "Services Agreement", "Master Services Agreement.docx"));
  assert.equal(pb?.name, "MSA playbook");
  const review = await lib.full.fullReview(paragraphs, "msa.docx", pb, async () => ({}));
  const sources = new Set(review.issues.map((i) => i.source));
  assert.deepEqual([...sources].sort(), ["playbook", "proofread", "risk"]);
  const ranks = review.issues.map((i) => lib.full.SEVERITIES.indexOf(i.severity));
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), "high comes before medium before low");
  const risk = review.issues.find((i) => i.source === "risk");
  assert.equal(risk?.edit?.found, true, "the risk fix is found in the document");

  const id = await lib.db.withOrg(orgA, (db) => lib.full.saveFullReview(db, orgA, lawyer, { id: null, filename: "msa.docx" }, review));
  assert.equal((await lib.db.withOrg(orgA, (db) => lib.full.getFullReview(db, id)))?.issues.length, review.issues.length);
  assert.equal(await lib.db.withOrg(orgB, (db) => lib.full.getFullReview(db, id)), null, "another firm cannot read it");

  const docx = await lib.list.issuesListDocx("Review firm A", "msa.docx", new Date(), review.issues);
  const zip = await JSZip.loadAsync(docx);
  const header = Object.keys(zip.files).find((f) => f.startsWith("word/header"));
  assert.ok(header && (await zip.file(header)?.async("string"))?.includes("Review firm A"), "the firm's name is in the page header");
  const body = (await zip.file("word/document.xml")?.async("string")) ?? "";
  assert.ok(body.includes("Our position") && body.includes("Proposed wording") && body.includes("Numbers do not match"));
});
