// Drafting sets: the clause library (save, search, fit into a document, who can change it),
// the closing checklist (every condition linked to its section, edits need edit access),
// and the document set (a term sheet gives 4 drafts whose names and defined terms match).
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;

const orgA = randomUUID();
const orgB = randomUUID();
const lee = randomUUID();
const sam = randomUUID();
const walled = randomUUID();
const outsider = randomUUID();
const ids: Record<string, string> = {};
const DRAFTS = 4;
/** Conditions in Sections 7.1 and 7.2 of the test agreement. */
const CONDITIONS = 5;
/** Every lettered line in Articles 7 and 8. */
const ALL_ITEMS = 12;

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const SPA = fixture("spa.txt");
const TERM_SHEET = fixture("term-sheet.txt");

type Lib = {
  db: typeof import("../lib/db");
  clauses: typeof import("../lib/clauses");
  checklist: typeof import("../lib/checklist");
  sets: typeof import("../lib/document-set");
  vaults: typeof import("../lib/vaults");
};
let lib: Lib;

/** The call fails with a message that holds this text. */
async function rejectsWith(p: Promise<unknown>, text: string): Promise<void> {
  await assert.rejects(p, (err: Error) => err.message.toLowerCase().includes(text.toLowerCase()));
}

async function addFile(filename: string, text: string): Promise<string> {
  const r = await lib.vaults.ingestBuffer({ orgId: orgA, userId: lee, vaultId: ids.vault, filename, data: Buffer.from(text, "utf8") });
  assert.ok(r.ok && r.documentId, r.error);
  return r.documentId;
}

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    clauses: await import("../lib/clauses"),
    checklist: await import("../lib/checklist"),
    sets: await import("../lib/document-set"),
    vaults: await import("../lib/vaults"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Drafting firm A'), ($2, 'Drafting firm B')", [orgA, orgB]);
  await lib.db.query(
    `INSERT INTO users (id, email, name, password_hash) VALUES ($1::uuid, $1::text || '@example.com', 'Lee', 'x'), ($2::uuid, $2::text || '@example.com', 'Sam', 'x'),
       ($3::uuid, $3::text || '@example.com', 'Wall', 'x'), ($4::uuid, $4::text || '@example.com', 'Out', 'x')`,
    [lee, sam, walled, outsider],
  );
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member'), ($1, $4, 'member'), ($5, $6, 'owner')", [
    orgA,
    lee,
    sam,
    walled,
    orgB,
    outsider,
  ]);
  await lib.db.withOrg(orgA, async (db) => {
    ids.matter = (await db.query<{ id: string }>("INSERT INTO matters (org_id, name, client, created_by) VALUES ($1, 'Bluefin', 'Northwind', $2) RETURNING id", [orgA, lee])).rows[0].id;
    ids.vault = (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'Bluefin deal', $2, 'private', $3) RETURNING id", [orgA, lee, ids.matter]))
      .rows[0].id;
    await db.query("INSERT INTO vault_members (org_id, vault_id, user_id, role) VALUES ($1, $2, $3, 'view')", [orgA, ids.vault, sam]);
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [orgA, ids.matter, walled, lee]);
  });
  ids.spa = await addFile("Bluefin SPA.txt", SPA);
  ids.termSheet = await addFile("Bluefin term sheet.txt", TERM_SHEET);
  ids.msa = await addFile("Acme MSA.txt", 'This Master Services Agreement is between Acme Corp. (the "Customer") and Beta LLC (the "Service Provider").');
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[lee, sam, walled, outsider]]);
  await lib.db.getPool().end();
});

test("defined terms are read from a contract, and a clause is fitted to them", opts, () => {
  const terms = lib.clauses.definedTerms('Acme Corp. (the "Customer") and Beta LLC (the “Service Provider”). "Losses" means all damages.');
  assert.deepEqual(terms, ["Customer", "Service Provider", "Losses"]);
  const fitted = lib.clauses.demoAdapt("The Supplier shall indemnify the Buyer against all Losses. The Buyer's notice", terms);
  assert.equal(fitted.text, "The Service Provider shall indemnify the Customer against all Losses. The Customer's notice");
  assert.deepEqual(fitted.changes.map((c) => c.to).sort(), ["Customer", "Service Provider"]);
  assert.equal(lib.clauses.demoAdapt("The Sellers agree.", ["Buyer"]).text, "The Sellers agree.");
});

test("a saved clause is found by search, fits into Word with the firm's terms, and only its author or an admin can change it", opts, async () => {
  const clause = await lib.db.withOrg(orgA, (db) =>
    lib.clauses.saveClause(db, orgA, sam, {
      name: "Mutual indemnity",
      kind: "Indemnity",
      notes: "Use when both sides give services.",
      body: "The Supplier shall indemnify the Customer against all third-party claims.",
      sourceDocumentId: ids.msa,
    }),
  );
  const found = await lib.db.withOrg(orgA, (db) => lib.clauses.listClauses(db, sam, "indemnify claims"));
  assert.ok(found.some((c) => c.id === clause.id));
  const byKind = await lib.db.withOrg(orgA, (db) => lib.clauses.listClauses(db, sam, "", "Indemnity"));
  assert.equal(byKind.length, 1);
  assert.equal(found[0].source_document_id, ids.msa);
  const hidden = (await lib.db.withOrg(orgA, (db) => lib.clauses.listClauses(db, walled, "indemnify claims")))[0];
  assert.equal(hidden.body, clause.body, "everyone in the firm can use the clause");
  assert.deepEqual([hidden.source, hidden.source_document_id, hidden.source_vault_id], [null, null, null], "the file it came from shows only to people who can open it");
  assert.equal((await lib.db.withOrg(orgA, (db) => lib.clauses.getClause(db, walled, clause.id))).source, null);
  const fitted = await lib.clauses.adaptClause(clause.body, SPA);
  assert.ok(fitted.text.includes("The Seller shall indemnify the Buyer"), fitted.text);
  await lib.db.withOrg(orgA, async (db) => {
    await rejectsWith(lib.clauses.requireClauseChange(db, walled, false, clause.id), "only the author");
    await lib.clauses.requireClauseChange(db, sam, false, clause.id);
    await lib.clauses.requireClauseChange(db, walled, true, clause.id);
  });
  await rejectsWith(
    lib.db.withOrg(orgA, (db) => lib.clauses.saveClause(db, orgA, walled, { name: "Walled", body: "x", sourceDocumentId: ids.spa })),
    "not found",
  );
  const other = await lib.db.withOrg(orgB, (db) => lib.clauses.listClauses(db, outsider, "indemnify"));
  assert.equal(other.length, 0);
});

test("the test purchase agreement gives a checklist with every condition linked to its section", opts, async () => {
  const items = lib.checklist.demoChecklist(SPA);
  assert.equal(items.length, ALL_ITEMS);
  const conditions = items.filter((i) => i.section.startsWith("7."));
  assert.equal(conditions.length, CONDITIONS);
  assert.deepEqual(
    conditions.map((i) => i.section),
    ["7.1(a)", "7.1(b)", "7.2(a)", "7.2(b)", "7.2(c)"],
  );
  assert.equal(items.find((i) => i.section === "7.1(a)")?.kind, "filing");
  assert.equal(items.find((i) => i.section === "7.2(b)")?.kind, "consent");
  assert.equal(items.find((i) => i.section === "8.2(a)")?.kind, "payment");
  assert.equal(items.find((i) => i.section === "8.2(a)")?.party, "Buyer");
  assert.equal(items.find((i) => i.section === "8.1(b)")?.party, "Seller");
  assert.equal(items.find((i) => i.section === "8.1(c)")?.party, "Seller");
  assert.equal(items.find((i) => i.section === "7.2(b)")?.party, "Seller");
  assert.ok(items.every((i) => SPA.includes(i.quote)));

  const id = await lib.checklist.buildChecklist(orgA, lee, ids.spa);
  const list = await lib.db.withOrg(orgA, (db) => lib.checklist.getChecklist(db, lee, id));
  assert.equal(list.items.length, ALL_ITEMS);
  assert.ok(list.items.every((i) => i.page === 1 && i.status === "open"));
  const first = list.items[0];
  const done = await lib.db.withOrg(orgA, (db) => lib.checklist.updateItem(db, lee, first.id, { status: "done", notes: "Filed Jan 4" }));
  assert.equal(done.status, "done");
  assert.equal(done.notes, "Filed Jan 4");
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.checklist.updateItem(db, lee, first.id, { status: "lost" })), "status");
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.checklist.updateItem(db, sam, first.id, { status: "open" })), "");
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.checklist.getChecklist(db, walled, id)), "not found");
  const rows = lib.checklist.checklistRows(list);
  assert.equal(rows.length, ALL_ITEMS + 1);
  await rejectsWith(lib.checklist.buildChecklist(orgA, lee, ids.msa), "no closing items");
});

test("the term sheet is read into a deal with the parties' names and defined terms", opts, () => {
  const deal = lib.sets.demoDeal(TERM_SHEET);
  assert.equal(deal.dealType, "Stock Purchase");
  assert.deepEqual(
    deal.parties.map((p) => [p.role, p.name, p.defined]),
    [
      ["buyer", "Northwind Holdings, Inc.", "Buyer"],
      ["seller", "Harbor Capital Partners LP", "Seller"],
      ["company", "Bluefin Robotics, Inc.", "Company"],
    ],
  );
  assert.equal(deal.parties[0].entity, "a Delaware corporation");
  assert.equal(deal.price, "$45,000,000");
  assert.equal(deal.closingDate, "March 31, 2027");
  assert.deepEqual(
    deal.otherTerms.map((t) => t.label),
    ["Escrow", "Non-Compete"],
  );
  const purchaser = lib.sets.demoDeal(TERM_SHEET.replace("Buyer:", "Purchaser:"));
  assert.equal(purchaser.parties[0].defined, "Purchaser");
});

test("the consistency check flags a draft that renames a party or swaps a defined term", opts, () => {
  const deal = lib.sets.demoDeal(TERM_SHEET);
  const good = "Northwind Holdings, Inc. (the \"Buyer\"), Harbor Capital Partners LP (the \"Seller\") and Bluefin Robotics, Inc. (the \"Company\") for $45,000,000.";
  assert.deepEqual(lib.sets.checkSet([{ kind: "consent", title: "Consent", markdown: good }], deal), []);
  const bad = good.replace("Northwind Holdings, Inc.", "Northwind Holdings Inc.").replace('"Buyer"', '"Purchaser"');
  const problems = lib.sets.checkSet([{ kind: "consent", title: "Consent", markdown: bad }], deal).map((p) => p.problem);
  assert.ok(problems.some((p) => p.includes("Northwind Holdings, Inc.")));
  assert.ok(problems.some((p) => p.includes('"Buyer"')));
  assert.ok(problems.some((p) => p.includes('"Purchaser"')));
});

test("a term sheet gives 4 Word drafts in the Vault whose defined terms and party names all match", opts, async () => {
  const setId = await lib.db.withOrg(orgA, (db) => lib.sets.startDocumentSet(db, orgA, lee, ids.vault, ids.termSheet));
  const job = await lib.db.query<{ kind: string }>("SELECT kind FROM jobs WHERE org_id = $1 AND payload->>'setId' = $2", [orgA, setId]);
  assert.equal(job[0]?.kind, "document-set");
  // Run it here, and not in a job worker another test file started.
  await lib.db.query("DELETE FROM jobs WHERE org_id = $1", [orgA]);
  await lib.sets.runDocumentSet(orgA, setId);
  const set = await lib.db.withOrg(orgA, (db) => lib.sets.getDocumentSet(db, lee, setId));
  assert.equal(set.status, "done");
  assert.equal(set.drafts.length, DRAFTS);
  assert.deepEqual(set.problems, []);
  assert.ok(set.drafts.every((d) => d.documentId && d.filename.endsWith(".docx")));
  const docs = await lib.db.withOrg(orgA, (db) =>
    db.query<{ text: string }>("SELECT string_agg(p.text, ' ') AS text FROM document_pages p WHERE p.document_id = ANY($1::uuid[]) GROUP BY p.document_id", [set.drafts.map((d) => d.documentId)]),
  );
  assert.equal(docs.rows.length, DRAFTS);
  docs.rows.forEach((d) => {
    ["Northwind Holdings, Inc.", "Harbor Capital Partners LP", "Bluefin Robotics, Inc.", "Buyer", "Seller", "Company"].forEach((w) => assert.ok(d.text.includes(w), `${w} missing`));
    assert.equal(d.text.includes("Purchaser"), false);
  });
  const audit = await lib.db.withOrg(orgA, (db) => db.query("SELECT action FROM audit_events WHERE action LIKE 'document_set.%' ORDER BY action"));
  assert.deepEqual(
    audit.rows.map((r) => r.action),
    ["document_set.done", "document_set.start"],
  );
});

test("only people who can edit the Vault can draft a set, and other firms cannot see it", opts, async () => {
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.sets.startDocumentSet(db, orgA, sam, ids.vault, ids.termSheet)), "");
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.sets.startDocumentSet(db, orgA, walled, ids.vault, ids.termSheet)), "not found");
  await rejectsWith(lib.db.withOrg(orgB, (db) => lib.sets.startDocumentSet(db, orgB, outsider, ids.vault, ids.termSheet)), "not found");
  const noDeal = await lib.db.withOrg(orgA, (db) => lib.sets.startDocumentSet(db, orgA, lee, ids.vault, ids.msa));
  await lib.db.query("DELETE FROM jobs WHERE org_id = $1", [orgA]);
  await rejectsWith(lib.sets.runDocumentSet(orgA, noDeal), "buyer and the seller");
  await lib.sets.documentSetFailed(orgA, noDeal, "The term sheet must name the buyer and the seller."); // What the job does next.
  await lib.sets.runDocumentSet(orgA, noDeal);
  const sets = await lib.db.withOrg(orgB, (db) => db.query("SELECT 1 FROM document_sets"));
  assert.equal(sets.rows.length, 0);
});

test("a set that stopped part way, or lost its term sheet, shows as failed with the reason", opts, async () => {
  const start = async (sheet: string) => {
    const id = await lib.db.withOrg(orgA, (db) => lib.sets.startDocumentSet(db, orgA, lee, ids.vault, sheet));
    await lib.db.query("DELETE FROM jobs WHERE org_id = $1", [orgA]);
    return id;
  };
  const view = (id: string) => lib.db.withOrg(orgA, (db) => lib.sets.getDocumentSet(db, lee, id));
  const stopped = await start(ids.termSheet);
  await lib.db.withOrg(orgA, (db) => db.query("UPDATE document_sets SET started_at = now(), drafts = '[{\"title\":\"APA\"}]' WHERE id = $1", [stopped]));
  await lib.sets.runDocumentSet(orgA, stopped);
  const s = await view(stopped);
  assert.equal(s.status, "failed");
  assert.match(s.error ?? "", /start the set again/);
  const lost = await start(ids.termSheet);
  await lib.db.withOrg(orgA, (db) => db.query("UPDATE document_sets SET term_sheet_id = NULL WHERE id = $1", [lost]));
  await lib.sets.runDocumentSet(orgA, lost);
  assert.match((await view(lost)).error ?? "", /term sheet was deleted/);
});

test("the notice counts only the drafts that were saved", opts, async () => {
  const setId = await lib.db.withOrg(orgA, (db) => lib.sets.startDocumentSet(db, orgA, lee, ids.vault, ids.termSheet));
  await lib.db.query("DELETE FROM jobs WHERE org_id = $1", [orgA]);
  const storage = process.env.STORAGE_DIR;
  process.env.STORAGE_DIR = "/dev/null/none"; // Nothing can be written here, so every save fails.
  await lib.sets.runDocumentSet(orgA, setId).finally(() => (storage === undefined ? delete process.env.STORAGE_DIR : (process.env.STORAGE_DIR = storage)));
  const set = await lib.db.withOrg(orgA, (db) => lib.sets.getDocumentSet(db, lee, setId));
  const note = await lib.db.withOrg(orgA, (db) => db.query<{ body: string }>("SELECT body FROM notifications WHERE link LIKE '%' || $1", [setId]));
  assert.equal(set.drafts.filter((d) => d.error).length, DRAFTS);
  assert.match(note.rows[0].body, /^0 of 4 drafts saved/);
});
