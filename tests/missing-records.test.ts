// The missing records finder from file to screen: reading clues, working out what is missing,
// and saving what people decide. Runs in demo mode, with made-up records.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;

const [orgA, orgB, lee, sam, viewer, walled, outsider] = Array.from({ length: 7 }, () => randomUUID());
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const FIXTURES = path.join(process.cwd(), "tests", "fixtures", "missing");
const ALL = fs.readdirSync(FIXTURES).sort();

type Lib = {
  db: typeof import("../lib/db");
  facts: typeof import("../lib/facts");
  injury: typeof import("../lib/injury");
  answers: typeof import("../lib/record-answers");
  medical: typeof import("../lib/medical-facts");
  vaults: typeof import("../lib/vaults");
  versions: typeof import("../lib/versions");
  data: typeof import("../lib/data-controls");
};
let lib: Lib;
const inA = <T>(fn: (db: import("../lib/db").Db) => Promise<T>) => lib.db.withOrg(orgA, fn);

async function fails(p: Promise<unknown>, status: number): Promise<void> {
  await assert.rejects(p, (err: Error & { status?: number }) => err.status === status);
}

async function newCase(name: string): Promise<{ matter: string; vault: string }> {
  return inA(async (db) => {
    const matter = (await db.query<{ id: string }>("INSERT INTO matters (org_id, name, client, created_by) VALUES ($1, $2, 'Dana Reyes', $3) RETURNING id", [orgA, name, lee])).rows[0].id;
    await db.query("INSERT INTO matter_members (org_id, matter_id, user_id, role) VALUES ($1, $2, $3, 'lead'), ($1, $2, $4, 'member')", [orgA, matter, lee, sam]);
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [orgA, matter, walled, lee]);
    const c = await lib.injury.startInjuryCase(db, orgA, lee, matter);
    await lib.injury.saveInjuryCase(db, orgA, lee, matter, { incident_date: "2026-03-14" });
    return { matter, vault: c.vault_id as string };
  });
}

async function addText(vaultId: string, filename: string, pages: string[]): Promise<string> {
  const r = await lib.vaults.ingestBuffer({ orgId: orgA, userId: lee, vaultId, filename, data: Buffer.from(pages.join("\n\n"), "utf8") });
  assert.ok(r.ok && r.documentId, r.error);
  // A text file is stored as one page, so the pages of the made-up record are put in by hand.
  await inA(async (db) => {
    await db.query("DELETE FROM document_pages WHERE document_id = $1", [r.documentId]);
    for (const [i, text] of pages.entries()) await db.query("INSERT INTO document_pages (org_id, document_id, page_no, text) VALUES ($1, $2, $3, $4)", [orgA, r.documentId, i + 1, text]);
  });
  return r.documentId;
}
const addFixture = (vault: string, name: string) => addText(vault, name, fs.readFileSync(path.join(FIXTURES, name), "utf8").split("\f"));

async function read(vault: string): Promise<void> {
  await lib.facts.runFacts(orgA, await inA((db) => lib.facts.startFacts(db, orgA, lee, vault)));
}
async function missing(matter: string) {
  const { view } = await inA((db) => lib.injury.injuryView(db, sam, matter));
  assert.ok(view?.records);
  return view.records;
}
const titles = async (matter: string) => (await missing(matter)).missing.map((m) => m.title);

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    facts: await import("../lib/facts"),
    injury: await import("../lib/injury"),
    answers: await import("../lib/record-answers"),
    medical: await import("../lib/medical-facts"),
    vaults: await import("../lib/vaults"),
    versions: await import("../lib/versions"),
    data: await import("../lib/data-controls"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Finder firm A'), ($2, 'Finder firm B')", [orgA, orgB]);
  const people: [string, string, string, string][] = [
    [lee, "Lee", orgA, "owner"],
    [sam, "Sam", orgA, "member"],
    [viewer, "Vi", orgA, "member"],
    [walled, "Wall", orgA, "admin"],
    [outsider, "Out", orgB, "owner"],
  ];
  for (const [id, name, org, role] of people) {
    await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1::uuid, $1::text || '@example.com', $2, 'x')", [id, name]);
    await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3)", [org, id, role]);
  }
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[lee, sam, viewer, walled, outsider]]);
  await lib.db.getPool().end();
});

/** The 10 gaps planted in tests/fixtures/missing, and how each one reads. */
const PLANTED: [string, RegExp][] = [
  ["pages 3 and 4 of the ER chart", /Pages 3 and 4 are missing from er-chart/],
  ["meloxicam was never filled", /pharmacy record for meloxicam/],
  ["nobody saw a neurologist", /Referral to neurology/],
  ["therapy on March 26 was not billed", /No bill from Lakeside Physical Therapy/],
  ["urgent care during the break", /No records from Gulf Coast Urgent Care/],
  ["the chiropractor's own records", /No records from Dr\. Omar Haddad/],
  ["the head CT", /No result for CT of the head/],
  ["the knee MRI", /No result for MRI of the left knee/],
  ["the June 10 follow-up was not billed", /No bill from Summit/],
  ["the pain clinic's records", /No records from Harbor Pain Center/],
];

test("on a case with planted gaps, it finds them and raises no false alarms", opts, async () => {
  const { matter, vault } = await newCase("Planted gaps");
  for (const name of ALL) await addFixture(vault, name);
  await read(vault);
  const found = await titles(matter);
  const missed = PLANTED.filter(([, re]) => !found.some((t) => re.test(t))).map(([what]) => what);
  assert.deepEqual(missed, []);
  assert.deepEqual(found.filter((t) => !PLANTED.some(([, re]) => re.test(t))), []);
  const items = (await missing(matter)).missing;
  const pain = items.find((m) => /Harbor Pain/.test(m.title));
  assert.deepEqual([pain?.sources[0].filename, pain?.sources[0].page], ["pain-bill.txt", 1]);
  assert.equal(items.find((m) => /Gulf Coast/.test(m.title))?.kind, "gap");
});

test("reading a new file closes the gap it fills, and nothing else", opts, async () => {
  const { matter, vault } = await newCase("New files");
  for (const name of ALL) await addFixture(vault, name);
  await read(vault);
  const start = await titles(matter);
  const closes = async (name: string, pages: string[], re: RegExp) => {
    const before = await titles(matter);
    assert.ok(before.some((t) => re.test(t)), `${name}: the gap is there first`);
    await addText(vault, name, pages);
    await read(vault);
    assert.deepEqual((await titles(matter)).sort(), before.filter((t) => !re.test(t)).sort(), name);
  };
  await closes("pain-note.txt", ["Provider: Harbor Pain Center\n05/05/2026 Trigger point injection given in the neck."], /Harbor Pain/);
  await closes("knee-mri.txt", ["Facility: Mercy General Hospital\nMRI of the left knee. Impression: no tear."], /left knee/);
  await closes("er-rest.txt", ["Facility: Mercy General Hospital\nPage 3 of 6\nVital signs.", "Facility: Mercy General Hospital\nPage 4 of 6\nNursing notes."], /Pages 3 and 4/);
  await closes("neuro.txt", ["Provider: Bay Neurology Group\n04/30/2026 New patient visit for headaches.", "Provider: Bay Neurology Group\n04/30/2026 New patient visit $400.00"], /neurology/);
  await closes("pharmacy-2.txt", ["Facility: Corner Pharmacy\n03/15/2026 Meloxicam 15 mg dispensed $9.00"], /meloxicam/);
  assert.equal((await titles(matter)).length, start.length - 5);
});

test("a clue keeps its quote and page, and one whose quote is not in the file is dropped", opts, async () => {
  const pages = ["Provider: Lakeside PT\n03/24/2026 First visit.", "Patient was referred to neurology."];
  const { clues } = await lib.medical.readMedicalRecord("pt.txt", pages);
  assert.deepEqual(clues.filter((c) => c.kind === "referral").map((c) => [c.specialty, c.page, c.quote]), [["neurology", 2, "Patient was referred to neurology."]]);
  const raw = { kind: "referral" as const, provider: "", people: "", specialty: "neurology", what: "", date: "", endDate: "", page: 1 };
  assert.equal(lib.medical.checkClue({ ...raw, quote: "sent to a neurologist" }, pages), null);
  assert.equal(lib.medical.checkClue({ ...raw, quote: "referred to neurology" }, pages)?.page, 2);
});

test("answers: a file covers it, or it is not needed, and either can be undone", opts, async () => {
  const { matter, vault } = await newCase("Answers");
  const bill = await addFixture(vault, "pain-bill.txt");
  await addFixture(vault, "ortho-notes.txt");
  await read(vault);
  const items = (await missing(matter)).missing;
  const pain = items.find((m) => /Harbor Pain/.test(m.title));
  const ortho = items.find((m) => /Summit/.test(m.title));
  assert.ok(pain && ortho);
  assert.equal(ortho.keys.length, 2);
  const answer = (keys: string[], body: Record<string, unknown>, who = sam) => inA((db) => lib.answers.answerMissing(db, orgA, who, matter, { keys, ...body }));

  await fails(answer(pain.keys, { status: "not_needed", reason: " " }), BAD_REQUEST);
  await fails(answer(pain.keys, { status: "covered" }), BAD_REQUEST);
  await fails(answer(pain.keys, { status: "maybe" }), BAD_REQUEST);
  await fails(answer(["bill|made up|2026-01-01"], { status: "not_needed", reason: "x" }), BAD_REQUEST);
  await fails(answer([], { status: "not_needed", reason: "x" }), BAD_REQUEST);
  const other = await newCase("Another case");
  const foreign = await addFixture(other.vault, "er-bill.txt");
  await fails(answer(pain.keys, { status: "covered", document_id: foreign }), BAD_REQUEST);

  await answer(pain.keys, { status: "covered", document_id: bill });
  await answer(ortho.keys, { status: "not_needed", reason: "Billed to workers' comp" });
  const after = await missing(matter);
  assert.ok(!after.missing.some((m) => /Harbor Pain|No bill from Summit/.test(m.title)));
  assert.deepEqual(after.settled.map((s) => [s.status, s.reason, s.filename, s.by]).sort(), [["covered", "", "pain-bill.txt", "Sam"], ["not_needed", "Billed to workers' comp", null, "Sam"]]);
  assert.equal(after.settled.length, 2, "two dates settled at once are one line");

  await inA((db) => lib.answers.undoAnswer(db, orgA, sam, matter, { keys: ortho.keys }));
  assert.ok((await titles(matter)).some((t) => /No bill from Summit/.test(t)));
  const log = await inA(async (db) => (await db.query<{ action: string }>("SELECT action FROM audit_events WHERE detail->>'matterId' = $1 AND action LIKE 'records.%' ORDER BY created_at", [matter])).rows.map((r) => r.action));
  assert.deepEqual(log, ["records.settled", "records.settled", "records.reopened"]);

  await inA((db) => db.query("DELETE FROM documents WHERE id = $1", [bill]));
  assert.equal((await missing(matter)).settled.length, 0, "an answer goes with the file it pointed to");
});

test("other firms, walled people and closed matters cannot answer", opts, async () => {
  const { matter, vault } = await newCase("Walls");
  await addFixture(vault, "pain-bill.txt");
  await read(vault);
  const [item] = (await missing(matter)).missing;
  const body = { keys: item.keys, status: "not_needed", reason: "x" };
  await fails(lib.db.withOrg(orgB, (db) => lib.answers.answerMissing(db, orgB, outsider, matter, body)), NOT_FOUND);
  await fails(inA((db) => lib.answers.answerMissing(db, orgA, walled, matter, body)), NOT_FOUND);
  await fails(inA((db) => lib.answers.answerMissing(db, orgA, viewer, matter, body)), NOT_FOUND);
  await fails(inA((db) => lib.answers.undoAnswer(db, orgA, walled, matter, { keys: item.keys })), NOT_FOUND);
  assert.equal((await inA((db) => lib.injury.injuryView(db, walled, matter))).view, null);
  assert.deepEqual((await lib.db.withOrg(orgB, (db) => db.query("SELECT 1 FROM record_clues WHERE vault_id = $1", [vault]))).rows, []);
  await inA((db) => db.query("UPDATE matters SET status = 'closed' WHERE id = $1", [matter]));
  await fails(inA((db) => lib.answers.answerMissing(db, orgA, lee, matter, body)), FORBIDDEN);
});

test("a file read before clues existed is read again, and raises nothing until then", opts, async () => {
  const { matter, vault } = await newCase("Older read");
  const doc = await addFixture(vault, "ortho-notes.txt");
  await read(vault);
  assert.ok((await titles(matter)).length > 0);
  await inA(async (db) => {
    await db.query("UPDATE fact_files SET reader = 1 WHERE document_id = $1", [doc]);
    await db.query("DELETE FROM record_clues WHERE document_id = $1", [doc]);
  });
  const old = await missing(matter);
  assert.deepEqual([old.unread, old.missing], [1, []]);
  await read(vault);
  assert.equal((await missing(matter)).unread, 0);
  assert.ok((await titles(matter)).length > 0);
});

test("a new version of a file replaces its clues", opts, async () => {
  const { matter, vault } = await newCase("New version");
  const doc = await addFixture(vault, "pain-bill.txt");
  await read(vault);
  assert.equal((await titles(matter)).length, 1);
  await lib.versions.uploadVersion(orgA, lee, doc, new File(["Provider: Harbor Pain Center\nThis bill was sent in error."], "pain-bill.txt", { type: "text/plain" }));
  await read(vault);
  assert.deepEqual(await titles(matter), []);
});

test("the export lists every answer, and retention clears them with the case", opts, async () => {
  const { matter, vault } = await newCase("Exported");
  await addFixture(vault, "pain-bill.txt");
  await read(vault);
  const [item] = (await missing(matter)).missing;
  await inA((db) => lib.answers.answerMissing(db, orgA, sam, matter, { keys: item.keys, status: "not_needed", reason: "The client is not claiming it" }));
  const JSZip = (await import("jszip")).default;
  const id = await lib.data.requestExport(orgA, lee, matter);
  await lib.data.buildExport(orgA, id);
  const zip = await JSZip.loadAsync((await lib.data.exportFile(orgA, id, matter, lee)).data);
  const csv = (await zip.file("missing records.csv")?.async("string")) ?? "";
  assert.match(csv, /Exported.*No records from Harbor Pain Center.*Not needed.*The client is not claiming it/);
  assert.match((await zip.file("README.txt")?.async("string")) ?? "", /missing records\.csv/);
  await inA((db) => db.query("DELETE FROM injury_cases WHERE matter_id = $1", [matter]));
  assert.equal((await inA((db) => db.query("SELECT 1 FROM record_answers WHERE matter_id = $1", [matter]))).rows.length, 0);
});
