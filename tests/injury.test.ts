// Personal injury matters: case details, reading medical records into facts, specials and gaps
// in care, and limitations dates.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;

const orgA = randomUUID();
const orgB = randomUUID();
const lee = randomUUID();
const sam = randomUUID();
const pat = randomUUID();
const walled = randomUUID();
const outsider = randomUUID();
const ids: Record<string, string> = {};
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;

type Lib = {
  db: typeof import("../lib/db");
  facts: typeof import("../lib/facts");
  injury: typeof import("../lib/injury");
  math: typeof import("../lib/injury-math");
  deadlines: typeof import("../lib/matter-deadlines");
  alerts: typeof import("../lib/date-alerts");
  medical: typeof import("../lib/medical-facts");
  vaults: typeof import("../lib/vaults");
  matters: typeof import("../lib/matters");
  demand: typeof import("../lib/demand");
  versions: typeof import("../lib/versions");
  usage: typeof import("../lib/usage");
};
let lib: Lib;

const inA = <T>(fn: (db: import("../lib/db").Db) => Promise<T>) => lib.db.withOrg(orgA, fn);

/** The call fails with this HTTP status. */
async function fails(p: Promise<unknown>, status: number): Promise<void> {
  await assert.rejects(p, (err: Error & { status?: number }) => err.status === status);
}

/** A new matter led by Lee, with Sam on the team and one person walled off. */
async function newMatter(name: string): Promise<string> {
  return inA(async (db) => {
    const id = (await db.query<{ id: string }>("INSERT INTO matters (org_id, name, client, created_by) VALUES ($1, $2, 'Dana Reyes', $3) RETURNING id", [orgA, name, lee])).rows[0].id;
    await db.query("INSERT INTO matter_members (org_id, matter_id, user_id, role) VALUES ($1, $2, $3, 'lead'), ($1, $2, $4, 'member')", [orgA, id, lee, sam]);
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [orgA, id, walled, lee]);
    return id;
  });
}

const FIXTURES = path.join(process.cwd(), "tests", "fixtures", "injury");
const fixture = (name: string) => fs.readFileSync(path.join(FIXTURES, name), "utf8");

async function addFile(vaultId: string, filename: string, text: string): Promise<string> {
  const r = await lib.vaults.ingestBuffer({ orgId: orgA, userId: lee, vaultId, filename, data: Buffer.from(text, "utf8") });
  assert.ok(r.ok && r.documentId, r.error);
  return r.documentId;
}

/** Read a Vault's new files and return its facts. */
async function readVault(vaultId: string) {
  const run = await inA((db) => lib.facts.startFacts(db, orgA, lee, vaultId));
  await lib.facts.runFacts(orgA, run);
  return inA((db) => lib.facts.listFacts(db, vaultId));
}

/** A new injury matter and its records Vault. */
async function newCase(name: string): Promise<{ matter: string; vault: string }> {
  const matter = await newMatter(name);
  const c = await inA((db) => lib.injury.startInjuryCase(db, orgA, lee, matter));
  return { matter, vault: c.vault_id as string };
}

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    facts: await import("../lib/facts"),
    injury: await import("../lib/injury"),
    math: await import("../lib/injury-math"),
    deadlines: await import("../lib/matter-deadlines"),
    alerts: await import("../lib/date-alerts"),
    medical: await import("../lib/medical-facts"),
    vaults: await import("../lib/vaults"),
    matters: await import("../lib/matters"),
    demand: await import("../lib/demand"),
    versions: await import("../lib/versions"),
    usage: await import("../lib/usage"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Injury firm A'), ($2, 'Injury firm B')", [orgA, orgB]);
  const people: [string, string, string, string][] = [
    [lee, "Lee", orgA, "owner"],
    [sam, "Sam", orgA, "member"],
    [pat, "Pat", orgA, "member"],
    [walled, "Wall", orgA, "admin"],
    [outsider, "Out", orgB, "owner"],
  ];
  await people.reduce(async (prev, [id, name, org, role]) => {
    await prev;
    await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1::uuid, $1::text || '@example.com', $2, 'x')", [id, name]);
    await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3)", [org, id, role]);
  }, Promise.resolve());
  ids.matter = await newMatter("Reyes v. Coastal Freight");
  await inA((db) => lib.injury.startInjuryCase(db, orgA, lee, ids.matter));
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[lee, sam, pat, walled, outsider]]);
  await lib.db.getPool().end();
});

// ---------------------------------------------------------------------------
// Case details
// ---------------------------------------------------------------------------

test("starting an injury case makes a records Vault for the matter team", opts, async () => {
  const c = await inA((db) => lib.injury.getInjuryCase(db, ids.matter));
  assert.equal(c?.stage, "intake");
  const v = await inA((db) => db.query("SELECT name, visibility, matter_id FROM vaults WHERE id = $1", [c?.vault_id]));
  assert.deepEqual(v.rows[0], { name: "Records: Reyes v. Coastal Freight", visibility: "matter", matter_id: ids.matter });
  assert.equal((await inA((db) => lib.matters.getMatter(db, ids.matter)))?.client_side, "plaintiff");
});

test("an injury case is saved on a matter", opts, async () => {
  await inA((db) => lib.injury.saveInjuryCase(db, orgA, sam, ids.matter, { incident_date: "2026-03-14", policy_limit: "$100,000", sol_date: "2028-03-14", stage: "records" }));
  const c = await inA((db) => lib.injury.getInjuryCase(db, ids.matter));
  assert.equal(c?.policy_limit, "100000.00");
  assert.equal(c?.incident_date, "2026-03-14");
  assert.equal(c?.sol_date, "2028-03-14");
  assert.equal(c?.stage, "records");
  await inA((db) => lib.injury.saveInjuryCase(db, orgA, sam, ids.matter, { insurer: "Harbor Mutual" }));
  const later = await inA((db) => lib.injury.getInjuryCase(db, ids.matter));
  assert.equal(later?.policy_limit, "100000.00", "fields that were not sent stay as they were");
  await inA((db) => lib.injury.saveInjuryCase(db, orgA, sam, ids.matter, { policy_limit: "" }));
  assert.equal((await inA((db) => lib.injury.getInjuryCase(db, ids.matter)))?.policy_limit, null);
});

test("bad dates and amounts are refused", opts, async () => {
  const save = (body: Record<string, unknown>) => inA((db) => lib.injury.saveInjuryCase(db, orgA, lee, ids.matter, body));
  await fails(save({ incident_date: "2026-02-30" }), BAD_REQUEST);
  await fails(save({ policy_limit: "lots" }), BAD_REQUEST);
  await fails(save({ policy_limit: "-5" }), BAD_REQUEST);
  await fails(save({ stage: "won" }), BAD_REQUEST);
});

test("walled people and other firms cannot see or change a case", opts, async () => {
  const check = (org: string, user: string, need: "see" | "edit") => lib.db.withOrg(org, (db) => lib.injury.requireInjuryCase(db, user, ids.matter, need));
  await fails(check(orgA, walled, "see"), NOT_FOUND);
  await fails(check(orgA, walled, "edit"), NOT_FOUND);
  await fails(check(orgB, outsider, "see"), NOT_FOUND);
  await fails(lib.db.withOrg(orgB, (db) => lib.injury.saveInjuryCase(db, orgB, outsider, ids.matter, { insurer: "x" })), NOT_FOUND);
  await fails(check(orgA, pat, "see"), NOT_FOUND);
  assert.equal((await check(orgA, sam, "edit")).matter_id, ids.matter);
});

test("a case can be added to an open matter, using one of its Vaults", opts, async () => {
  const matter = await newMatter("Reyes slip and fall");
  const [mine, other] = await inA(async (db) => {
    const add = async (name: string, m: string | null) =>
      (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, $2, $3, 'private', $4) RETURNING id", [orgA, name, lee, m])).rows[0].id;
    return [await add("Old records", matter), await add("Someone else's", null)];
  });
  const doc = (
    await inA((db) =>
      db.query<{ id: string }>("INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, 'er.txt', 'text/plain', 1, 'k', 'ready') RETURNING id", [orgA, mine]),
    )
  ).rows[0].id;
  await inA((db) => db.query("INSERT INTO fact_files (org_id, document_id, version) VALUES ($1, $2, 1)", [orgA, doc]));
  await fails(inA((db) => lib.injury.saveInjuryCase(db, orgA, pat, matter, { vault_id: mine })), FORBIDDEN);
  await fails(inA((db) => lib.injury.saveInjuryCase(db, orgA, lee, matter, { vault_id: other })), BAD_REQUEST);
  const c = await inA((db) => lib.injury.saveInjuryCase(db, orgA, lee, matter, { vault_id: mine }));
  assert.equal(c.vault_id, mine);
  const read = await inA((db) => db.query("SELECT 1 FROM fact_files WHERE document_id = $1", [doc]));
  assert.equal(read.rows.length, 0, "files are read again, this time for bills");
});

test("a closed matter's case is read-only", opts, async () => {
  const matter = await newMatter("Closed injury");
  await inA((db) => lib.injury.startInjuryCase(db, orgA, lee, matter));
  await inA((db) => db.query("UPDATE matters SET status = 'closed' WHERE id = $1", [matter]));
  assert.ok(await inA((db) => lib.injury.requireInjuryCase(db, lee, matter, "see")));
  await fails(inA((db) => lib.injury.requireInjuryCase(db, lee, matter, "edit")), FORBIDDEN);
});

test("losing the records Vault keeps the case, for the team only", opts, async () => {
  const matter = await newMatter("No Vault");
  const c = await inA((db) => lib.injury.startInjuryCase(db, orgA, lee, matter));
  await inA((db) => db.query("DELETE FROM vaults WHERE id = $1", [c.vault_id]));
  assert.equal((await inA((db) => lib.injury.requireInjuryCase(db, sam, matter, "edit"))).vault_id, null);
  await fails(inA((db) => lib.injury.requireInjuryCase(db, pat, matter, "see")), NOT_FOUND);
});

test("legal hold refuses deleting a case", opts, async () => {
  const matter = await newMatter("Held injury");
  await inA((db) => lib.injury.startInjuryCase(db, orgA, lee, matter));
  await inA((db) => db.query("UPDATE matters SET hold = true WHERE id = $1", [matter]));
  await assert.rejects(
    inA((db) => db.query("DELETE FROM injury_cases WHERE matter_id = $1", [matter])),
    (err: Error & { code?: string }) => err.code === "WL001",
  );
});

test("the hold trigger still covers every table it did before", opts, async () => {
  const fn = await lib.db.query<{ src: string }>("SELECT prosrc AS src FROM pg_proc WHERE proname = 'refuse_held_delete'");
  const guarded = await lib.db.query<{ t: string }>("SELECT tgrelid::regclass::text AS t FROM pg_trigger WHERE tgfoid = 'refuse_held_delete'::regproc");
  const missing = guarded.map((r) => r.t).filter((t) => !fn[0].src.includes(`'${t}'`));
  assert.deepEqual(missing, []);
});

test("a case added to an open matter can get a new records Vault", opts, async () => {
  const matter = await newMatter("Late injury");
  await inA((db) => db.query("UPDATE matters SET client_side = 'claimant' WHERE id = $1", [matter]));
  await fails(inA((db) => lib.injury.saveInjuryCase(db, orgA, pat, matter, { new_vault: true })), FORBIDDEN);
  const c = await inA((db) => lib.injury.saveInjuryCase(db, orgA, sam, matter, { new_vault: true }));
  assert.ok(c.vault_id);
  assert.equal((await inA((db) => lib.matters.getMatter(db, matter)))?.client_side, "claimant", "a side already picked is kept");
});

test("the matter page hides the records from people outside the team", opts, async () => {
  const view = (user: string) => inA((db) => lib.injury.injuryView(db, user, ids.matter));
  assert.equal((await view(sam)).view?.canEdit, true);
  assert.deepEqual(await view(pat), { exists: true, view: null });
  assert.equal((await import("../lib/typed-day")).daysLeft("2028-03-14", "2028-03-01"), 13);
});

// ---------------------------------------------------------------------------
// Reading medical records
// ---------------------------------------------------------------------------

const PAGES = 900;
const PAGE_CHARS = 2_000;
const CHUNK = 150_000;

test("every page of a long record is read", opts, () => {
  const pages = Array.from({ length: PAGES }, (_, i) => `p${i + 1} `.padEnd(PAGE_CHARS, "x"));
  const chunks = lib.medical.chunkPages(pages, CHUNK);
  assert.deepEqual(chunks.flatMap((c) => c.pages), pages);
  assert.ok(chunks.every((c) => c.pages.join("").length <= CHUNK));
  assert.ok(chunks.every((c) => c.pages[0] === pages[c.first - 1]));
});

test("one page longer than the limit is split, and keeps its page number", opts, () => {
  const long = "y".repeat(CHUNK * 2 + 1);
  const chunks = lib.medical.chunkPages(["a", long, "b"], CHUNK);
  assert.equal(chunks.flatMap((c) => c.pages).join(""), `a${long}b`);
  assert.deepEqual(chunks.map((c) => c.first), [1, 2, 2, 2, 3]);
});

test("a quote is found on the page the AI named, even when it repeats", opts, () => {
  const pages = Array.from({ length: 8 }, () => "Nothing here.");
  pages[1] = pages[6] = "Mercy General Hospital\nPatient seen for neck\n   pain today.";
  const find = (q: string, claimed: number) => lib.medical.quotePage(q, pages, claimed);
  assert.equal(find("Mercy General Hospital", 7), 7);
  assert.equal(find("Mercy General Hospital", 4), 2);
  assert.equal(find("Patient seen for neck pain today.", 2), 2, "line breaks do not matter");
  assert.equal(find("Patient seen for back pain today.", 2), null);
  assert.equal(find("  ", 2), null);
});

test("demo mode reads visits, diagnoses and bills", opts, async () => {
  const { facts } = await lib.medical.readMedicalRecord("er.txt", ["Facility: Mercy General Hospital\n03/14/2026 Diagnosis: cervical strain\n03/24/2026 Therapy visit", "Total due $1,250.00"]);
  assert.deepEqual(
    facts.map((f) => [f.kind, f.date, f.provider, f.amount, f.page, f.needsReview]),
    [
      ["injury", "2026-03-14", "Mercy General Hospital", null, 1, false],
      ["visit", "2026-03-24", "Mercy General Hospital", null, 1, false],
      ["bill", "", "Mercy General Hospital", 1250, 2, true],
    ],
  );
});

test("a bill whose quote is not in the file is kept and flagged", opts, () => {
  const f = lib.medical.checkFact({ kind: "bill", date: "2026-03-14", provider: "Mercy", description: "ER bill", amount: 1250, quote: "Total: $1,250", page: 1 }, ["Total due $1,250.00"]);
  assert.equal(f.page, null);
  assert.equal(f.needsReview, true);
  assert.equal(f.note, "Quote not found in the file.");
  assert.equal(f.amount, 1250);
});

test("an injury Vault's files give visits, injuries and bills with providers", opts, async () => {
  const { vault } = await newCase("Read records");
  await addFile(vault, "er-note.txt", fixture("er-note.txt"));
  await addFile(vault, "hospital-bill.txt", fixture("hospital-bill.txt"));
  const facts = await readVault(vault);
  assert.deepEqual(new Set(facts.map((f) => f.kind)), new Set(["visit", "injury", "bill"]));
  const bill = facts.find((f) => f.kind === "bill");
  assert.deepEqual([bill?.amount, bill?.provider, bill?.happened_on, bill?.page, bill?.counted], ["1250.00", "Mercy General Hospital", "2026-03-14", 1, true]);
  const entities = await inA((db) => lib.facts.listEntities(db, vault));
  assert.deepEqual(entities.map((e) => [e.name, e.kind]), [["Mercy General Hospital", "organization"]]);
  assert.deepEqual(bill?.people, ["Mercy General Hospital"]);
});

test("facts a person edited survive a new read, without a second copy", opts, async () => {
  const { vault } = await newCase("Edited bill");
  const doc = await addFile(vault, "hospital-bill.txt", fixture("hospital-bill.txt"));
  const bill = (await readVault(vault)).find((f) => f.kind === "bill");
  assert.ok(bill);
  await inA((db) => lib.facts.updateFact(db, orgA, sam, bill.id, { date: "2026-03-14", description: "ER bill", people: bill.people, issue: "", provider: "Mercy General", amount: "$1,100.00" }));
  await inA((db) => db.query("DELETE FROM fact_files WHERE document_id = $1", [doc]));
  const bills = (await readVault(vault)).filter((f) => f.kind === "bill");
  assert.deepEqual(bills.map((f) => [f.amount, f.provider, f.edited]), [["1100.00", "Mercy General", true]]);
});

test("saving a flagged fact clears its flag", opts, async () => {
  const { vault } = await newCase("Flagged");
  await addFile(vault, "note.txt", "Facility: Mercy General Hospital\nTotal due $85.00");
  const [flagged] = await readVault(vault);
  assert.deepEqual([flagged.needs_review, flagged.review_note], [true, "No date found in the record."]);
  await inA((db) => lib.facts.updateFact(db, orgA, lee, flagged.id, { date: "2026-04-01", description: flagged.description, people: flagged.people, issue: "" }));
  const [saved] = await inA((db) => lib.facts.listFacts(db, vault));
  assert.deepEqual([saved.needs_review, saved.review_note, saved.amount], [false, "", "85.00"]);
});

test("other Vaults read as before", opts, async () => {
  const vault = await inA(
    async (db) => (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility) VALUES ($1, 'Contracts', $2, 'private') RETURNING id", [orgA, lee])).rows[0].id,
  );
  await addFile(vault, "memo.txt", "On January 10, 2024, Maria Lopez paid invoice 7 for $1,250.00.\n03/14/2026 Diagnosis: cervical strain");
  const facts = await readVault(vault);
  assert.deepEqual(facts.map((f) => [f.kind, f.amount, f.needs_review]), [["event", null, false]]);
});

test("the likely AI use is worked out before reading", opts, async () => {
  const { vault } = await newCase("Estimate");
  const text = `Facility: Mercy\n${"z".repeat(7_984)}`;
  await addFile(vault, "long.txt", text);
  const before = await inA((db) => lib.facts.unreadSize(db, vault));
  assert.equal(before.files, 1);
  assert.ok(Math.abs(before.tokens - text.length / 4) < 10, String(before.tokens));
  await readVault(vault);
  assert.deepEqual(await inA((db) => lib.facts.unreadSize(db, vault)), { files: 0, tokens: 0 });
});

test("the reading note compares the likely use with what is left this month", opts, () => {
  const note = lib.facts.readingNote;
  assert.equal(note({ files: 0, tokens: 0 }, 100), "");
  assert.equal(note({ files: 2, tokens: 600_000 }, 2_000_000), "Reading 2 new files will use about 600,000 of the 2,000,000 AI tokens your firm has left this month.");
  assert.equal(note({ files: 1, tokens: 540_123 }, null), "Reading 1 new file will use about 540,000 AI tokens.");
  assert.match(note({ files: 1, tokens: 540_000 }, 500_000), /more than is left, so some files may not be read/);
});

test("an amount or a date that its quote contradicts is flagged", opts, () => {
  const text = "Total due $1,250.00 on 03/15/2026";
  const check = (amount: number, date: string, quote = text, page = text) => lib.medical.checkFact({ kind: "bill", date, provider: "Mercy", description: "ER bill", amount, quote, page: 1 }, [page]);
  assert.deepEqual([check(1250, "2026-03-15").needsReview, check(1250, "2026-03-15").note], [false, ""]);
  assert.match(check(12500, "2026-03-15").note, /amount doesn't match/);
  assert.match(check(1250, "2026-03-14").note, /date doesn't match/);
  const page = "Statement for care on March 14th, 2026\nX-ray 73110\n85.00";
  assert.equal(check(85, "2026-03-14", "X-ray 73110", page).note, "", "a quote with neither is checked against the file");
  assert.match(check(850, "2026-03-14", "X-ray 73110", page).note, /amount/);
  assert.match(check(85, "2026-04-13", "X-ray 73110", page).note, /date/);
  ["3-14-26 $85", "Mar. 14, 2026 $85", "14 March 2026 $85.00", "3/14 visit $85", "2026-03-14: 85.00"].forEach((q) => assert.equal(check(85, "2026-03-14", q, q).note, "", q));
});

// ---------------------------------------------------------------------------
// Specials, gaps and duplicates
// ---------------------------------------------------------------------------

type MathFact = import("../lib/injury-math").MathFact;
const bill = (id: string, amount: number, more: Partial<MathFact> = {}): MathFact => ({ id, kind: "bill", provider: "Mercy", amount: amount.toFixed(2), happened_on: "2026-03-14", counted: true, document_id: "a", ...more });
const visit = (id: string, date: string): MathFact => ({ ...bill(id, 0), kind: "visit", amount: null, happened_on: date });

test("bills add up in cents", opts, () => {
  assert.equal(lib.math.specialsTotal([bill("1", 0.1), bill("2", 0.2)]), 0.3);
  assert.equal(lib.math.specialsTotal([visit("1", "2026-03-14")]), 0);
});

test("excluded bills leave the total", opts, () => {
  const facts = [bill("1", 1250), bill("2", 1250, { counted: false })];
  assert.equal(lib.math.specialsTotal(facts), 1250);
  assert.deepEqual(lib.math.specialsByProvider(facts), [{ provider: "Mercy", total: 1250, count: 1, first: "2026-03-14", last: "2026-03-14" }]);
});

test("one provider under two spellings is one line, largest total first", opts, () => {
  const rows = lib.math.specialsByProvider([bill("1", 85, { provider: "Lakeside PT" }), bill("2", 100), bill("3", 50, { provider: "Mercy, Inc.", happened_on: "2026-04-01" }), bill("4", 10, { provider: "" })]);
  assert.deepEqual(rows.map((r) => [r.provider, r.total, r.first, r.last]), [
    ["Mercy", 150, "2026-03-14", "2026-04-01"],
    ["Lakeside PT", 85, "2026-03-14", "2026-03-14"],
    ["Provider not named", 10, "2026-03-14", "2026-03-14"],
  ]);
});

test("the same charge in two files is a possible duplicate", opts, () => {
  const dup = lib.math.possibleDuplicates;
  assert.deepEqual(dup([bill("1", 1250), bill("2", 1250, { provider: "Mercy, Inc.", document_id: "b" }), bill("3", 40)]), [["1", "2"]]);
  assert.deepEqual(dup([bill("1", 1250), bill("2", 1250, { happened_on: "2026-03-15" })]), []);
  assert.deepEqual(dup([bill("1", 1250), bill("2", 1250, { counted: false })]), [], "settled once a copy is left out");
  assert.deepEqual(dup([bill("1", 1250), bill("2", 1250, { provider: "Lakeside" })]), []);
});

test("gaps over 30 days are listed", opts, () => {
  const visits = [visit("3", "2026-05-20"), visit("1", "2026-03-14"), visit("2", "2026-04-13")];
  assert.deepEqual(lib.math.findGaps(visits, null), [{ from: "2026-04-13", to: "2026-05-20", days: 37 }]);
  assert.deepEqual(lib.math.findGaps([visit("1", "2026-03-14")], "2026-02-01"), [{ from: "2026-02-01", to: "2026-03-14", days: 41 }]);
  assert.deepEqual(lib.math.findGaps([visit("1", "2020-01-01"), visit("2", "2026-03-20")], "2026-03-14"), [], "care from before the incident is not a gap");
});

test("leaving a bill out sticks after a new read, and needs edit rights", opts, async () => {
  const { vault } = await newCase("Duplicates");
  await addFile(vault, "hospital-bill.txt", fixture("hospital-bill.txt"));
  const ledger = await addFile(vault, "collections-ledger.txt", fixture("collections-ledger.txt"));
  const first = await readVault(vault);
  const groups = lib.math.possibleDuplicates(first);
  assert.equal(groups.length, 1);
  assert.equal(lib.math.specialsTotal(first), 2585);
  const copy = first.find((f) => f.document_id === ledger && groups[0].includes(f.id));
  assert.ok(copy);
  await fails(inA((db) => lib.facts.setCounted(db, pat, copy.id, false)), NOT_FOUND);
  await inA((db) => lib.facts.setCounted(db, sam, copy.id, false));
  await inA((db) => db.query("DELETE FROM fact_files WHERE document_id = $1", [ledger]));
  const again = await readVault(vault);
  assert.equal(lib.math.specialsTotal(again), 1335);
  assert.deepEqual(lib.math.possibleDuplicates(again), []);
});

test("two bills a person said to keep are not flagged again, until a third copy turns up", opts, async () => {
  const { vault } = await newCase("Keep both");
  await addFile(vault, "hospital-bill.txt", fixture("hospital-bill.txt"));
  await addFile(vault, "collections-ledger.txt", fixture("collections-ledger.txt"));
  const [group] = lib.math.possibleDuplicates(await readVault(vault));
  await group.reduce(async (prev, id) => {
    await prev;
    await inA((db) => lib.facts.keepDuplicate(db, sam, id));
  }, Promise.resolve());
  const kept = await inA((db) => lib.facts.listFacts(db, vault));
  assert.deepEqual(lib.math.possibleDuplicates(kept), []);
  assert.equal(lib.math.specialsTotal(kept), 2585);
  await addFile(vault, "statement.txt", `Copy for the patient\n${fixture("hospital-bill.txt")}`);
  assert.equal(lib.math.possibleDuplicates(await readVault(vault))[0].length, 3);
});

test("the case card gets its totals, gaps and flags in one read", opts, async () => {
  const { matter, vault } = await newCase("Card");
  await addFile(vault, "er-note.txt", fixture("er-note.txt"));
  await addFile(vault, "therapy-record.txt", fixture("therapy-record.txt"));
  await addFile(vault, "collections-ledger.txt", fixture("collections-ledger.txt"));
  await readVault(vault);
  const c = await inA((db) => lib.injury.requireInjuryCase(db, sam, matter, "see"));
  const r = await inA((db) => lib.injury.injuryRecords(db, c));
  assert.equal(r?.total, 1875);
  assert.deepEqual(r?.gaps, [{ from: "2026-04-07", to: "2026-05-20", days: 43 }]);
  assert.equal(r?.toCheck, 1);
  assert.equal(r?.unread, 0);
});

// ---------------------------------------------------------------------------
// Limitations dates
// ---------------------------------------------------------------------------

const SOL = "2030-06-30";
const OUT_30 = "2030-05-31";
const alerts = (userId: string, matter: string) =>
  inA(async (db) => (await db.query<{ title: string; link: string }>("SELECT title, link FROM notifications WHERE user_id = $1 AND kind = 'limitations' AND link = $2 ORDER BY created_at", [userId, `/matters/${matter}`])).rows);

/** A case with a limitations date, and no other case left to alert about. */
async function solCase(name: string, sol = SOL): Promise<string> {
  await inA((db) => db.query("UPDATE injury_cases SET sol_date = NULL"));
  const { matter } = await newCase(name);
  await inA((db) => lib.injury.saveInjuryCase(db, orgA, lee, matter, { sol_date: sol }));
  return matter;
}

test("each limitations alert is sent once", opts, async () => {
  const matter = await solCase("Alert once");
  const send = (today: string) => lib.deadlines.sendMatterDeadlineAlerts(orgA, "", today);
  assert.equal(await send("2029-06-30"), 0, "a year out is too early");
  assert.equal(await send("2030-01-15"), 1, "the 180-day alert");
  assert.equal(await send(OUT_30), 1);
  assert.equal(await send(OUT_30), 0);
  assert.equal(await send("2030-06-01"), 0);
  assert.equal(await send("2030-06-25"), 1);
  await inA((db) => lib.injury.saveInjuryCase(db, orgA, lee, matter, { sol_date: "2030-07-30" }));
  assert.equal(await send("2030-07-01"), 1, "a changed date can alert again");
  assert.equal((await alerts(sam, matter))[1].title, "30 days left to file suit: Alert once");
});

test("alerts reach the matter team and skip walled people", opts, async () => {
  const matter = await solCase("Alert team");
  await inA((db) => db.query("INSERT INTO matter_members (org_id, matter_id, user_id, role) VALUES ($1, $2, $3, 'member')", [orgA, matter, walled]));
  await lib.deadlines.sendMatterDeadlineAlerts(orgA, "", OUT_30);
  assert.equal((await alerts(lee, matter)).length, 1);
  assert.equal((await alerts(sam, matter)).length, 1);
  assert.equal((await alerts(pat, matter)).length, 0);
  assert.equal((await alerts(walled, matter)).length, 0);
});

test("with nobody on the team, a firm admin still gets the alert", opts, async () => {
  const matter = await solCase("No team");
  await inA((db) => db.query("DELETE FROM matter_members WHERE matter_id = $1", [matter]));
  await inA((db) => db.query("UPDATE injury_cases SET created_by = NULL WHERE matter_id = $1", [matter]));
  assert.equal(await lib.deadlines.sendMatterDeadlineAlerts(orgA, "", OUT_30), 1);
  assert.equal((await alerts(lee, matter)).length, 1);
  assert.equal((await alerts(walled, matter)).length, 0);
});

test("no alert once the claim is filed or settled", opts, async () => {
  const send = () => lib.deadlines.sendMatterDeadlineAlerts(orgA, "", OUT_30);
  const filed = await solCase("Filed");
  assert.equal((await inA((db) => lib.injury.saveInjuryCase(db, orgA, lee, filed, { sol_done: true }))).sol_done, true);
  assert.equal(await send(), 0);
  await inA((db) => lib.injury.saveInjuryCase(db, orgA, lee, filed, { sol_done: false, stage: "settled" }));
  assert.equal(await send(), 0);
  await inA((db) => lib.injury.saveInjuryCase(db, orgA, lee, filed, { stage: "sent" }));
  await inA((db) => db.query("UPDATE matters SET status = 'closed' WHERE id = $1", [filed]));
  assert.equal(await send(), 0);
  await inA((db) => db.query("UPDATE matters SET status = 'open' WHERE id = $1", [filed]));
  assert.equal(await send(), 1);
});

test("an overdue date still shows", opts, async () => {
  const matter = await solCase("Overdue", "2020-01-31");
  const [d] = await inA((db) => lib.deadlines.matterDeadlines(db, sam, 365));
  assert.deepEqual([d.matter_id, d.matter, d.due_on, d.done, d.days_left < 0], [matter, "Overdue", "2020-01-31", false, true]);
  assert.deepEqual(await inA((db) => lib.deadlines.matterDeadlines(db, pat, 365)), [], "people outside the team do not see it");
  assert.deepEqual(await inA((db) => lib.deadlines.matterDeadlines(db, walled, 365)), []);
});

test("the calendar link includes limitations dates the person can see", opts, async () => {
  await solCase("Calendar case");
  const mine = await lib.alerts.calendarFor(await lib.alerts.newCalendarLink(orgA, sam), "https://app.example.com");
  assert.match(mine ?? "", /DTSTART;VALUE=DATE:20300630/);
  assert.match(mine ?? "", /SUMMARY:Limitations date: Calendar case/);
  const theirs = await lib.alerts.calendarFor(await lib.alerts.newCalendarLink(orgA, pat), "https://app.example.com");
  assert.doesNotMatch(theirs ?? "", /Calendar case/);
});

// ---------------------------------------------------------------------------
// Reading again with Claude (a stub of the API)
// ---------------------------------------------------------------------------

type Read = { kind: string; date?: string; provider?: string; description?: string; amount?: number; quote: string; page?: number };
const aiFact = (f: Read) => ({ date: "2026-03-24", provider: "Lakeside Physical Therapy", description: f.quote, amount: 0, page: 1, ...f });
/** What the stub reads in a file: facts, or "refuse". It gets the text that was sent. */
type Reader = (content: string) => Read[] | "refuse";

const stub: { reader: Reader; calls: number } = { reader: () => [], calls: 0 };
const realFetch = globalThis.fetch;

/** Stands in for the API. The client keeps the first fetch it sees, so there is one stub, and tests change its reader. */
async function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  if (!String(input instanceof Request ? input.url : input).includes("/v1/messages")) return realFetch(input, init);
  stub.calls += 1;
  const facts = stub.reader(JSON.parse(String(init?.body)).messages[0].content);
  const refused = facts === "refuse";
  const text = refused ? "" : JSON.stringify({ facts: facts.map(aiFact) });
  const body = { id: "msg_1", type: "message", role: "assistant", model: "stub", content: [{ type: "text", text }], stop_reason: refused ? "refusal" : "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } };
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
}

/** Run something with a stub in place of Claude. Returns how many calls were made. */
async function withAi(reader: Reader, fn: () => Promise<unknown>): Promise<number> {
  Object.assign(stub, { reader, calls: 0 });
  globalThis.fetch = fakeFetch as typeof fetch;
  process.env.ANTHROPIC_API_KEY = "sk-ant-test";
  try {
    await fn();
  } finally {
    delete process.env.ANTHROPIC_API_KEY;
    globalThis.fetch = realFetch;
  }
  return stub.calls;
}

const newVersion = (doc: string, filename: string, text: string) => lib.versions.uploadVersion(orgA, lee, doc, new File([text], filename, { type: "text/plain" }));
const factsIn = (vault: string) => inA((db) => lib.facts.listFacts(db, vault));
const THERAPY = "03/24/2026 Therapy evaluation $180.00";
const VISIT: Read = { kind: "visit", quote: THERAPY };
const BILL: Read = { kind: "bill", quote: THERAPY, amount: 180 };

test("a visit and a bill with the same quote are not mixed up in a new read", opts, async () => {
  const check = async (name: string, order: Read[], touch: (vault: string) => Promise<void>, total: number) => {
    const { vault } = await newCase(name);
    const doc = await addFile(vault, "therapy.txt", THERAPY);
    await withAi(() => order, () => readVault(vault));
    await touch(vault);
    await newVersion(doc, "therapy.txt", `${THERAPY}\nPage 1 of 1`);
    await withAi(() => order, () => readVault(vault));
    const facts = await factsIn(vault);
    assert.deepEqual(facts.map((f) => f.kind).sort(), ["bill", "visit"], name);
    assert.equal(lib.math.specialsTotal(facts), total, name);
    assert.ok(facts.every((f) => !f.needs_review && f.version === 2), name);
  };
  const one = async (vault: string, kind: string) => (await factsIn(vault)).find((f) => f.kind === kind)?.id as string;
  await check("Left out, visit first", [VISIT, BILL], async (v) => inA(async (db) => lib.facts.setCounted(db, sam, await one(v, "bill"), false)), 0);
  await check("Visit edited, bill first", [BILL, VISIT], async (v) => inA(async (db) => lib.facts.updateFact(db, orgA, sam, await one(v, "visit"), { date: "2026-03-24", description: "Therapy evaluation", people: [], issue: "" })), 180);
});

test("a fact a person kept is flagged when the new version no longer has it, and cites the version it came from", opts, async () => {
  const { matter, vault } = await newCase("Corrected bill");
  const doc = await addFile(vault, "therapy.txt", THERAPY);
  await withAi(() => [BILL], () => readVault(vault));
  await inA(async (db) => lib.facts.keepDuplicate(db, sam, (await factsIn(vault))[0].id));
  const corrected = "03/24/2026 Therapy evaluation, corrected charge $95.00";
  await newVersion(doc, "therapy.txt", corrected);
  await withAi(() => [{ kind: "bill", quote: corrected, amount: 95 }], () => readVault(vault));
  const facts = await factsIn(vault);
  const old = facts.find((f) => f.amount === "180.00");
  assert.deepEqual([old?.needs_review, old?.version], [true, 1]);
  assert.match(old?.review_note ?? "", /read again/);
  assert.equal(facts.find((f) => f.amount === "95.00")?.version, 2);
  const demand = await inA((db) => lib.demand.openDemand(db, orgA, lee, matter));
  const s = demand.sections.find((x) => x.key === "specials");
  assert.ok(s);
  const drafted = await lib.demand.draftDemandSection(orgA, lee, s.id, { tone: "standard", instruction: "", revision: s.revision });
  assert.deepEqual(drafted.sources.map((x) => [x.quote, x.version]).sort(), [[corrected, 2], [THERAPY, 1]].sort());
  await inA((db) => lib.facts.setCounted(db, sam, old?.id as string, false));
  const after = await factsIn(vault);
  assert.equal(lib.math.specialsTotal(after), 95);
  assert.ok(after.every((f) => !f.needs_review), "leaving the old bill out settles it");
});

test("a changed reading of a bill someone left out is flagged, so it cannot slip back into the total", opts, async () => {
  const { vault } = await newCase("Reworded");
  const doc = await addFile(vault, "therapy.txt", THERAPY);
  await withAi(() => [BILL], () => readVault(vault));
  await inA(async (db) => lib.facts.setCounted(db, sam, (await factsIn(vault))[0].id, false));
  await newVersion(doc, "therapy.txt", `${THERAPY} `);
  await withAi(() => [{ ...BILL, date: "" }], () => readVault(vault));
  const fresh = (await factsIn(vault)).find((f) => f.counted);
  assert.equal(fresh?.needs_review, true);
  assert.match(fresh?.review_note ?? "", /changed or left out/);
});

test("a reworded reading of a bill someone corrected is flagged", opts, async () => {
  const { vault } = await newCase("Corrected amount");
  const doc = await addFile(vault, "therapy.txt", THERAPY);
  await withAi(() => [BILL], () => readVault(vault));
  await inA(async (db) => lib.facts.updateFact(db, orgA, sam, (await factsIn(vault))[0].id, { date: "2026-03-24", description: "Evaluation", people: [], issue: "", kind: "bill", amount: "$150.00" }));
  await newVersion(doc, "therapy.txt", `${THERAPY} `);
  await withAi(() => [{ ...BILL, quote: "Therapy evaluation $180.00" }], () => readVault(vault));
  const fresh = (await factsIn(vault)).find((f) => f.amount === "180.00");
  assert.equal(fresh?.needs_review, true);
});

test("a fact added by hand cites the version it was added from, and is flagged when its words are gone", opts, async () => {
  const { vault } = await newCase("By hand");
  const doc = await addFile(vault, "therapy.txt", THERAPY);
  await inA((db) => lib.facts.addFact(db, orgA, sam, vault, { date: "2026-03-24", description: "Evaluation", people: [], issue: "", documentId: doc, page: 1, quote: THERAPY, kind: "bill", amount: "180" }));
  assert.equal((await factsIn(vault))[0].version, 1);
  await newVersion(doc, "therapy.txt", "03/24/2026 Nothing was charged.");
  await withAi(() => [], () => readVault(vault));
  const [mine] = await factsIn(vault);
  assert.deepEqual([mine.version, mine.needs_review], [1, true]);
});

test("a file that cannot be read is named, and the others are still read", opts, async () => {
  const { vault } = await newCase("One refused");
  await addFile(vault, "refused.txt", "Do not read this page.");
  await addFile(vault, "therapy.txt", THERAPY);
  await withAi((c) => (c.includes("Do not read") ? "refuse" : [BILL]), () => readVault(vault));
  assert.deepEqual((await factsIn(vault)).map((f) => f.filename), ["therapy.txt"]);
  const run = await inA((db) => lib.facts.latestRun(db, vault));
  assert.equal(run?.status, "failed");
  assert.equal(run?.files_done, 1);
  assert.match(run?.error ?? "", /refused\.txt/);
  assert.equal((await inA((db) => lib.facts.unreadSize(db, vault))).files, 1, "it can be tried again");
});

test("a file larger than the firm's remaining AI allowance is not started", opts, async () => {
  const { vault } = await newCase("Too large");
  await addFile(vault, "large.txt", `${THERAPY}\n`.repeat(200));
  const before = process.env.AI_MONTHLY_TOKEN_LIMIT;
  process.env.AI_MONTHLY_TOKEN_LIMIT = "1500";
  try {
    const calls = await withAi(() => [BILL], () => lib.usage.inOrg(orgA, () => readVault(vault), lee));
    assert.equal(calls, 0);
  } finally {
    if (before === undefined) delete process.env.AI_MONTHLY_TOKEN_LIMIT;
    else process.env.AI_MONTHLY_TOKEN_LIMIT = before;
  }
  assert.match((await inA((db) => lib.facts.latestRun(db, vault)))?.error ?? "", /large\.txt.*needs about 2,000 AI tokens/);
});

test("a records Vault cannot be moved away from its case", opts, async () => {
  const { matter, vault } = await newCase("Stay put");
  const other = await newMatter("Another matter");
  const move = (to: string | null) => inA((db) => lib.matters.fileVault(db, orgA, lee, vault, to));
  await fails(move(null), BAD_REQUEST);
  await fails(move(other), BAD_REQUEST);
  await move(matter);
  assert.ok((await inA((db) => lib.injury.injuryView(db, sam, matter))).view, "the team still sees the case");
  const plain = await inA(async (db) => (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, matter_id, visibility) VALUES ($1, 'Plain', $2, $3, 'matter') RETURNING id", [orgA, lee, matter])).rows[0].id);
  await inA((db) => lib.matters.fileVault(db, orgA, lee, plain, null));
  const row = await inA(async (db) => (await db.query("SELECT matter_id, visibility FROM vaults WHERE id = $1", [plain])).rows[0]);
  assert.deepEqual(row, { matter_id: null, visibility: "private" });
});

test("a closed matter's case cannot be edited, wherever its Vault is filed", opts, async () => {
  const { matter, vault } = await newCase("Closed case");
  await inA((db) => db.query("UPDATE vaults SET matter_id = NULL, visibility = 'firm' WHERE id = $1", [vault]));
  await inA((db) => db.query("UPDATE matters SET status = 'closed' WHERE id = $1", [matter]));
  await fails(inA((db) => lib.injury.saveInjuryCase(db, orgA, lee, matter, { state: "Ohio" })), BAD_REQUEST);
});

test("opening a matter saves its team and case details in one go, or saves nothing", opts, async () => {
  const { openMatter } = await import("../lib/open-matter");
  const id = await inA((db) =>
    openMatter(db, orgA, lee, {
      name: "Ortiz v. Vale Transit",
      number: "2026-0142",
      client: "Rosa Ortiz",
      kind: "injury",
      members: [{ userId: sam, role: "member" }, { userId: lee, role: "member" }],
      injury: { incident: "Hit at a crosswalk", incident_date: "2025-03-14", state: "Oregon", policy_limit: "$100,000", sol_date: "2027-03-14" },
    }),
  );
  await inA(async (db) => {
    const team = await lib.matters.matterTeam(db, id);
    assert.deepEqual(new Map(team.map((m) => [m.user_id, m.role])), new Map([[lee, "lead"], [sam, "member"]]), "the person who opens it stays its lead");
    const c = await lib.injury.getInjuryCase(db, id);
    assert.equal(c?.state, "Oregon");
    assert.equal(c?.policy_limit, "100000.00");
    assert.equal(c?.sol_date, "2027-03-14");
    assert.ok(c?.vault_id, "the case has a Vault for its records");
    assert.equal((await lib.matters.getMatter(db, id))?.client_side, "plaintiff");
  });

  const count = () => inA(async (db) => (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM matters")).rows[0].n);
  const before = await count();
  await fails(inA((db) => openMatter(db, orgA, lee, { name: "Bad date", kind: "injury", injury: { sol_date: "someday" } })), BAD_REQUEST);
  await fails(inA((db) => openMatter(db, orgA, lee, { name: "Stranger", members: [{ userId: outsider, role: "member" }] })), BAD_REQUEST);
  assert.equal(await count(), before, "a refused matter leaves nothing behind");
});

test("a general matter keeps the side that was typed and ignores case details", opts, async () => {
  const { openMatter } = await import("../lib/open-matter");
  const id = await inA((db) => openMatter(db, orgA, lee, { name: "Acme / Beta merger", client_side: "buyer", injury: { state: "Oregon" } }));
  await inA(async (db) => {
    assert.equal((await lib.matters.getMatter(db, id))?.client_side, "buyer");
    assert.equal(await lib.injury.getInjuryCase(db, id), null);
  });
});

// ---------------------------------------------------------------------------
// Saves from an older page, bills from before the accident, and reads that stop
// ---------------------------------------------------------------------------

test("a save from an older page is refused, and only the fields sent change", opts, async () => {
  const { matter } = await newCase("Two editors");
  const save = (body: Record<string, unknown>) => inA((db) => lib.injury.saveInjuryCase(db, orgA, lee, matter, body));
  const { revision } = await save({ insurer: "Harbor", sol_date: "2028-03-14" });
  const saved = await save({ sol_date: "2028-03-10", revision });
  assert.deepEqual([saved.sol_date, saved.insurer], ["2028-03-10", "Harbor"]);
  await assert.rejects(save({ insurer: "Old tab", revision }), (err: Error & { status?: number }) => err.status === 409 && /refresh/.test(err.message));
  assert.equal((await inA((db) => lib.injury.getInjuryCase(db, matter)))?.insurer, "Harbor");
  assert.equal((await save({ insurer: "Coastal", revision: saved.revision })).sol_date, "2028-03-10");
});

test("bills from before the date of loss are left out until a person counts them, and undated ones count", opts, async () => {
  const { matter, vault } = await newCase("Earlier care");
  const add = (date: string, amount: string) => inA((db) => lib.facts.addFact(db, orgA, lee, vault, { date, description: "Bill", kind: "bill", provider: "Mercy", amount, people: [], issue: "" }));
  const old = await add("2019-05-01", "$500");
  await add("2026-03-14", "$100");
  await add("", "$10");
  const records = async () => {
    const c = await inA((db) => lib.injury.getInjuryCase(db, matter));
    assert.ok(c);
    return inA((db) => lib.injury.injuryRecords(db, c));
  };
  assert.equal((await records())?.total, 610, "with no date of loss, every bill counts");
  await inA((db) => lib.injury.saveInjuryCase(db, orgA, lee, matter, { incident_date: "2026-03-14" }));
  const before = await records();
  assert.deepEqual([before?.total, before?.undated, before?.leftOut.map((f) => [f.id, f.early])], [110, 1, [[old, true]]]);
  await inA((db) => lib.facts.setCounted(db, lee, old, true));
  await inA((db) => lib.facts.setCounted(db, lee, old, true)); // A second click changes nothing.
  const counted = await records();
  assert.deepEqual([counted?.total, counted?.leftOut.length], [610, 0]);
  await inA((db) => lib.facts.setCounted(db, lee, old, false));
  const out = await records();
  assert.deepEqual([out?.total, out?.leftOut.length], [110, 1]);
});

test("a read goes on after a restart, and one with no job left can be started again", opts, async () => {
  const { vault } = await newCase("Restarted");
  await addFile(vault, "hospital-bill.txt", fixture("hospital-bill.txt"));
  const start = () => inA((db) => lib.facts.startFacts(db, orgA, lee, vault));
  const first = await start();
  await lib.db.query("UPDATE fact_runs SET started_at = now() - interval '6 minutes' WHERE id = $1", [first]);
  assert.equal(await start(), first, "its job is still waiting");
  await lib.facts.runFacts(orgA, first);
  const done = await inA((db) => lib.facts.latestRun(db, vault));
  assert.deepEqual([done?.status, done?.files_done], ["done", 1]);

  await addFile(vault, "ledger.txt", "Facility: Mercy\n03/20/2026 Total due $40.00");
  const second = await start();
  await lib.db.query("UPDATE fact_runs SET started_at = now() WHERE id = $1", [second]);
  await lib.db.query("UPDATE jobs SET status = 'done' WHERE payload->>'runId' = $1", [second]);
  const stopped = await inA((db) => lib.facts.latestRun(db, vault));
  assert.deepEqual([stopped?.status, /stopped/.test(stopped?.error ?? "")], ["failed", true]);
  const third = await start();
  assert.notEqual(third, second);
  await lib.facts.runFacts(orgA, third);
  assert.equal((await factsIn(vault)).filter((f) => f.kind === "bill").length, 2);
});

test("a file with no text is named, and stays on the list of files to read", opts, async () => {
  const { vault } = await newCase("Blank scan");
  await addFile(vault, "hospital-bill.txt", fixture("hospital-bill.txt"));
  const blank = await addFile(vault, "scan.txt", "x");
  await inA((db) => db.query("UPDATE document_pages SET text = '' WHERE document_id = $1", [blank]));
  await inA((db) => db.query("UPDATE documents SET char_count = 0 WHERE id = $1", [blank]));
  const facts = await readVault(vault);
  const run = await inA((db) => lib.facts.latestRun(db, vault));
  assert.equal(run?.status, "failed");
  assert.match(run?.error ?? "", /scan\.txt: There's no text/);
  assert.ok(facts.some((f) => f.kind === "bill"), "the other file is read");
  assert.equal((await inA((db) => lib.facts.unreadSize(db, vault))).files, 1);
});

test("a fact with a rough date keeps it when something else is changed", opts, async () => {
  const { vault } = await newCase("Rough date");
  const id = await inA((db) => lib.facts.addFact(db, orgA, lee, vault, { date: "", description: "Fell", people: [], issue: "" }));
  await inA((db) => db.query("UPDATE facts SET date_text = 'Spring 2024' WHERE id = $1", [id]));
  const save = (date: string) => inA((db) => lib.facts.updateFact(db, orgA, lee, id, { date, description: "Fell at work", people: [], issue: "" }));
  await save("Spring 2024");
  const [f] = await factsIn(vault);
  assert.deepEqual([f.date_text, f.happened_on, f.description], ["Spring 2024", null, "Fell at work"]);
  await fails(save("Summer 2024"), BAD_REQUEST);
});
