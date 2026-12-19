// Litigation facts and docket sync: names merged across files, 50 case files giving a facts
// table where every row links to its quote, editing, the Word chronology, "who knew what, when",
// and a CourtListener docket (faked with a stub fetch) adding new filings to the Vault.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;
process.env.COURTLISTENER_TOKEN = "cl-test";
process.env.COURTLISTENER_URL = "http://cl.test";
process.env.COURTLISTENER_STORAGE_URL = "http://storage.test";

const orgA = randomUUID();
const orgB = randomUUID();
const lee = randomUUID();
const sam = randomUUID();
const walled = randomUUID();
const outsider = randomUUID();
const ids: Record<string, string> = {};
const FILES = 50;
const KEY = 3;
const FILLER = FILES - KEY;
const OFFSET_WIDTH = 10;
const ENTRY_ID = 100;
const PAD = 2;
const TWO = 2;
/** The entry number in "gov.uscourts.dcd.1.13.0.pdf". */
const FROM_END = -3;
const SEARCH_SHOWS = 3;
const YEAR = 2024;
const FEB = 2;
const NOT_A_DAY = 30;
const OK = 200;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const DOCKET = "68571705";
const FIRST_ENTRIES = 12;
const FIRST_IMPORT = 10;
const DAYS_IN_MONTH = 28;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Lib = {
  db: typeof import("../lib/db");
  facts: typeof import("../lib/facts");
  dockets: typeof import("../lib/dockets");
  docx: typeof import("../lib/docx");
  vaults: typeof import("../lib/vaults");
};
let lib: Lib;

/** The call fails with a message that holds this text. */
async function rejectsWith(p: Promise<unknown>, text: string): Promise<void> {
  await assert.rejects(p, (err: Error) => err.message.toLowerCase().includes(text.toLowerCase()));
}

/** A one-page PDF holding a line of text. */
function pdf(text: string): Buffer {
  const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const parts = objects.reduce<{ body: string; offsets: number[] }>(
    (acc, o, i) => ({ body: `${acc.body}${i + 1} 0 obj\n${o}\nendobj\n`, offsets: [...acc.offsets, acc.body.length] }),
    { body: "%PDF-1.4\n", offsets: [] },
  );
  const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${parts.offsets.map((o) => `${String(o).padStart(OFFSET_WIDTH, "0")} 00000 n \n`).join("")}`;
  return Buffer.from(`${parts.body}${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${parts.body.length}\n%%EOF\n`, "latin1");
}

// ---------------------------------------------------------------------------
// A fake CourtListener
// ---------------------------------------------------------------------------

type FakeEntry = { id: number; entry_number: number; date_filed: string; description: string; recap_documents: { description: string; is_available: boolean; filepath_local: string | null; attachment_number: number | null }[] };
const realFetch = globalThis.fetch;
let entries: FakeEntry[] = [];
let entriesDenied = false;
let calls: string[] = [];

const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

function entry(n: number, description: string): FakeEntry {
  return {
    id: n * ENTRY_ID,
    entry_number: n,
    date_filed: `${YEAR}-${String(Math.ceil(n / TWO)).padStart(PAD, "0")}-${String((n % DAYS_IN_MONTH) + 1).padStart(PAD, "0")}`,
    description,
    recap_documents: [{ description, is_available: true, filepath_local: `recap/gov.uscourts.dcd.1/gov.uscourts.dcd.1.${n}.0.pdf`, attachment_number: null }],
  };
}

async function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const u = new URL(String(input instanceof Request ? input.url : input));
  if (u.host !== "cl.test" && u.host !== "storage.test") return realFetch(input, init);
  calls.push(u.pathname + u.search);
  if (u.host === "storage.test") {
    const n = u.pathname.split(".").at(FROM_END) ?? "";
    const e = entries.find((x) => String(x.entry_number) === n);
    return e ? new Response(new Uint8Array(pdf(`Docket entry ${n}: ${e.description}`)), { status: OK }) : new Response("", { status: NOT_FOUND });
  }
  if (u.pathname === `/api/rest/v4/dockets/${DOCKET}/`) {
    return reply(OK, { id: Number(DOCKET), case_name: "Acme Robotics v. Harbor Steel", docket_number: "1:24-cv-00123", court_id: "dcd", absolute_url: `/docket/${DOCKET}/acme-v-harbor/` });
  }
  if (u.pathname === "/api/rest/v4/docket-entries/") {
    if (entriesDenied) return reply(FORBIDDEN, { detail: "You do not have permission." });
    return reply(OK, { next: null, results: [...entries].reverse() });
  }
  if (u.pathname === "/api/rest/v4/search/") {
    const docs = entries.flatMap((e) => e.recap_documents.map((d) => ({ ...d, entry_number: e.entry_number, entry_date_filed: `${e.date_filed}T00:00:00-07:00` })));
    return reply(OK, { results: [{ docket_id: Number(DOCKET), recap_documents: docs.slice(-SEARCH_SHOWS) }] });
  }
  return reply(NOT_FOUND, {});
}

// ---------------------------------------------------------------------------
// The case files
// ---------------------------------------------------------------------------

const KEY_FILES = [
  {
    name: "Lopez email.txt",
    text: "From: Maria Lopez\nOn January 10, 2024, Maria Lopez, the Quality Manager, emailed J. Smith about a crack in the housing, a possible defect.\nShe asked for a hold on shipments.",
  },
  {
    name: "Invoice approval.txt",
    text: "Approval memo\nJohn Smith, the CFO, approved invoice 7 from Harbor Steel LLC on February 2, 2024.\nPayment went out the next week.",
  },
  {
    name: "Board minutes.txt",
    text: "Minutes of the board of Acme Robotics, Inc.\nOn March 15, 2024, Mr. Smith told the board about the defect in the housing.\nThe board asked for a recall plan.",
  },
];

async function addFile(filename: string, text: string): Promise<string> {
  const r = await lib.vaults.ingestBuffer({ orgId: orgA, userId: lee, vaultId: ids.vault, filename, data: Buffer.from(text, "utf8") });
  assert.ok(r.ok && r.documentId, r.error);
  return r.documentId;
}

before(async () => {
  if (!url) return;
  globalThis.fetch = fakeFetch as typeof fetch;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    facts: await import("../lib/facts"),
    dockets: await import("../lib/dockets"),
    docx: await import("../lib/docx"),
    vaults: await import("../lib/vaults"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Lit firm A'), ($2, 'Lit firm B')", [orgA, orgB]);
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
    ids.matter = (await db.query<{ id: string }>("INSERT INTO matters (org_id, name, client, created_by) VALUES ($1, 'Acme v. Harbor', 'Acme', $2) RETURNING id", [orgA, lee])).rows[0].id;
    ids.vault = (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'Acme case files', $2, 'private', $3) RETURNING id", [orgA, lee, ids.matter]))
      .rows[0].id;
    await db.query("INSERT INTO vault_members (org_id, vault_id, user_id, role) VALUES ($1, $2, $3, 'view')", [orgA, ids.vault, sam]);
    await db.query("INSERT INTO matter_members (org_id, matter_id, user_id, role) VALUES ($1, $2, $3, 'member')", [orgA, ids.matter, sam]);
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [orgA, ids.matter, walled, lee]);
  });
  await KEY_FILES.reduce(async (prev, f) => {
    await prev;
    ids[f.name] = await addFile(f.name, f.text);
  }, Promise.resolve());
  await Array.from({ length: FILLER }).reduce<Promise<void>>(async (prev, _, i) => {
    await prev;
    const month = MONTHS[(i % MONTHS.length)];
    await addFile(`Shipping report ${i + 1}.txt`, `Shipping report ${i + 1}\nOn ${month} ${(i % DAYS_IN_MONTH) + 1}, 2023, Dana Wu of Harbor Steel LLC shipped order ${i + 1} to Acme Robotics, Inc.`);
  }, Promise.resolve());
});

after(async () => {
  globalThis.fetch = realFetch;
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[lee, sam, walled, outsider]]);
  await lib.db.getPool().end();
});

test("names, companies, roles and dated events are read from a file", opts, () => {
  const found = lib.facts.demoFacts(KEY_FILES[0].text + "\n" + KEY_FILES[1].text);
  const names = found.entities.map((e) => `${e.kind}:${e.name}`);
  assert.ok(names.includes("person:Maria Lopez"));
  assert.ok(names.includes("person:J. Smith"));
  assert.ok(names.includes("person:John Smith"));
  assert.ok(names.includes("organization:Harbor Steel LLC"));
  assert.equal(names.some((n) => n.includes("Quality Manager") || n.includes("January")), false);
  assert.ok(found.entities.some((e) => e.name === "Maria Lopez" && e.role === "Quality Manager"));
  assert.equal(found.entities.find((e) => e.name === "John Smith")?.role, "CFO");
  assert.deepEqual(
    found.events.map((e) => [e.date, e.issue]),
    [
      ["2024-01-10", "Defect"],
      ["2024-02-02", "Payment"],
    ],
  );
  assert.deepEqual(lib.facts.sentences("Acme Robotics, Inc. paid J. Smith. Then it stopped."), ["Acme Robotics, Inc. paid J. Smith.", "Then it stopped."]);
  assert.equal(lib.facts.isoDate(YEAR, FEB, NOT_A_DAY), "");
});

test("the same person under different names is matched, and different people are not", opts, () => {
  assert.ok(lib.facts.samePerson("J. Smith", "John Smith"));
  assert.ok(lib.facts.samePerson("Mr. Smith", "John Q. Smith"));
  assert.equal(lib.facts.samePerson("Jane Smith", "John Smith"), false);
  assert.equal(lib.facts.samePerson("J. Smith", "John Smithers"), false);
  assert.equal(lib.facts.orgKey("Acme Robotics, Inc."), lib.facts.orgKey("ACME Robotics Inc"));
  const known = [
    { id: "1", kind: "person" as const, name: "John Smith", aliases: [], role: "" },
    { id: "2", kind: "person" as const, name: "Jane Smith", aliases: [], role: "" },
  ];
  assert.equal(lib.facts.matchEntity(known, "person", "J. Smith"), null);
  assert.equal(lib.facts.matchEntity(known, "person", "Jo. Smith")?.id ?? null, null);
  assert.equal(lib.facts.matchEntity(known, "person", "Jane Smith")?.id, "2");
});

test("50 case files give a facts table where every row links to its quote", opts, async () => {
  const runId = await lib.db.withOrg(orgA, (db) => lib.facts.startFacts(db, orgA, lee, ids.vault));
  // A second click while it runs does not start another read.
  assert.equal(await lib.db.withOrg(orgA, (db) => lib.facts.startFacts(db, orgA, lee, ids.vault)), runId);
  await lib.db.query("DELETE FROM jobs WHERE org_id = $1", [orgA]);
  await lib.facts.runFacts(orgA, runId);
  const data = await lib.db.withOrg(orgA, async (db) => ({
    run: await lib.facts.latestRun(db, ids.vault),
    facts: await lib.facts.listFacts(db, ids.vault),
    entities: await lib.facts.listEntities(db, ids.vault),
    pages: (await db.query<{ document_id: string; page_no: number; text: string }>("SELECT p.document_id, p.page_no, p.text FROM document_pages p JOIN documents d ON d.id = p.document_id WHERE d.vault_id = $1", [ids.vault])).rows,
  }));
  assert.equal(data.run?.status, "done");
  assert.equal(data.run?.files_done, FILES);
  assert.equal(data.facts.length, FILES);
  data.facts.forEach((f) => {
    const page = data.pages.find((p) => p.document_id === f.document_id && p.page_no === f.page);
    assert.ok(page && f.quote && page.text.includes(f.quote), `fact ${f.description} links to its quote`);
  });
  data.entities.forEach((e) => {
    const page = data.pages.find((p) => p.document_id === e.document_id && p.page_no === e.page);
    assert.ok(page && page.text.includes(e.quote), `${e.name} links to its quote`);
  });
  const smith = data.entities.filter((e) => e.name.includes("Smith"));
  assert.equal(smith.length, 1);
  assert.equal(smith[0].name, "John Smith");
  assert.deepEqual([...smith[0].aliases].sort(), ["J. Smith", "Mr. Smith"]);
  assert.equal(smith[0].role, "CFO");
  assert.equal(data.entities.find((e) => e.name === "Maria Lopez")?.role, "Quality Manager");
  assert.equal(smith[0].mentions, KEY_FILES.length);
  assert.equal(data.entities.filter((e) => e.name.includes("Harbor Steel")).length, 1);
  assert.deepEqual(
    data.facts.slice(0, 1).map((f) => f.happened_on),
    ["2023-01-01"],
  );
  // Reading again only reads new files.
  const again = await lib.db.withOrg(orgA, (db) => lib.facts.startFacts(db, orgA, lee, ids.vault));
  await lib.facts.runFacts(orgA, again);
  const second = await lib.db.withOrg(orgA, (db) => lib.facts.latestRun(db, ids.vault));
  assert.equal(second?.files_total, 0);
});

test("people can add, edit and delete facts and merge names; viewers, walled people and other firms cannot", opts, async () => {
  const factId = await lib.db.withOrg(orgA, (db) =>
    lib.facts.addFact(db, orgA, lee, ids.vault, { date: "March 20, 2024", description: "Acme issued a recall of the housing.", people: ["Acme Robotics, Inc."], issue: "Defect" }),
  );
  const added = await lib.db.withOrg(orgA, async (db) => (await lib.facts.listFacts(db, ids.vault, { issue: "Defect" })).find((f) => f.id === factId));
  assert.equal(added?.happened_on, "2024-03-20");
  assert.equal(added?.source, "person");
  assert.deepEqual(added?.people, ["Acme Robotics, Inc."]);
  await lib.db.withOrg(orgA, (db) => lib.facts.updateFact(db, orgA, lee, factId, { date: "2024-03-21", description: "Acme announced a recall.", people: [], issue: "Defect" }));
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.facts.updateFact(db, orgA, lee, factId, { date: "soon", description: "x" })), "write the date");
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.facts.addFact(db, orgA, sam, ids.vault, { description: "x" })), "");
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.facts.removeFact(db, walled, factId)), "not found");
  await rejectsWith(lib.db.withOrg(orgB, (db) => lib.facts.removeFact(db, outsider, factId)), "not found");
  await lib.db.withOrg(orgA, (db) => lib.facts.removeFact(db, lee, factId));

  const entities = await lib.db.withOrg(orgA, (db) => lib.facts.listEntities(db, ids.vault));
  const dana = entities.find((e) => e.name === "Dana Wu");
  const maria = entities.find((e) => e.name === "Maria Lopez");
  assert.ok(dana && maria);
  await lib.db.withOrg(orgA, (db) => lib.facts.mergeEntity(db, lee, maria.id, dana.id));
  const after = await lib.db.withOrg(orgA, async (db) => ({ entities: await lib.facts.listEntities(db, ids.vault), facts: await lib.facts.listFacts(db, ids.vault, { person: dana.id }) }));
  assert.equal(after.entities.some((e) => e.id === maria.id), false);
  assert.ok(after.entities.find((e) => e.id === dana.id)?.aliases.includes("Maria Lopez"));
  assert.equal(after.facts.length, FILLER + 1);
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.facts.mergeEntity(db, sam, dana.id, dana.id)), "");
});

test("the Word chronology has one row per event, each with a citation", opts, async () => {
  const facts = await lib.db.withOrg(orgA, (db) => lib.facts.listFacts(db, ids.vault));
  const buf = await lib.docx.tableToDocx({ title: "Chronology", subtitle: "Test", headers: ["Date", "Event", "People", "Source"], widths: [1, 1, 1, 1], rows: lib.facts.chronologyRows(facts) });
  const JSZip = (await import("jszip")).default;
  const xml = await (await JSZip.loadAsync(buf)).file("word/document.xml")?.async("string");
  assert.ok(xml);
  assert.equal(xml.split("<w:tr>").length - 1 + (xml.split("<w:tr ").length - 1), facts.length + 1);
  assert.ok(xml.includes("Lopez email.txt, p. 1"));
  assert.ok(xml.includes("January 10, 2024"));
});

test("asking when the CFO first learned of the defect cites the earliest file and says how sure it is", opts, async () => {
  const a = await lib.db.withOrg(orgA, (db) => lib.facts.askFacts(db, orgA, lee, ids.vault, { question: "When did the CFO first learn of the defect?" }));
  assert.equal(a.earliest?.filename, "Lopez email.txt");
  assert.equal(a.earliest?.happened_on, "2024-01-10");
  assert.equal(a.confidence, "high");
  assert.ok(a.answer.includes("John Smith"));
  assert.ok(a.cited.some((f) => f.filename === "Board minutes.txt"));
  const none = await lib.db.withOrg(orgA, (db) => lib.facts.askFacts(db, orgA, lee, ids.vault, { question: "When did the CFO learn about the merger?" }));
  assert.equal(none.confidence, "low");
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.facts.askFacts(db, orgA, walled, ids.vault, { question: "x" })), "not found");
});

test("a linked docket adds a new filing and its free document to the Vault, and tells the team", opts, async () => {
  assert.equal(lib.dockets.docketIdFrom(`https://www.courtlistener.com/docket/${DOCKET}/acme-v-harbor/`), DOCKET);
  assert.throws(() => lib.dockets.docketIdFrom("https://www.courtlistener.com/opinion/1/"), (e: Error) => e.message.includes("docket link"));
  entries = Array.from({ length: FIRST_ENTRIES }, (_, i) => entry(i + 1, `Filing ${i + 1}`));
  calls = [];
  const linkId = await lib.db.withOrg(orgA, (db) => lib.dockets.linkDocket(db, orgA, lee, ids.matter, { docket: `https://www.courtlistener.com/docket/${DOCKET}/x/`, vaultId: ids.vault }));
  await lib.db.query("DELETE FROM jobs WHERE org_id = $1", [orgA]);
  assert.equal(await lib.dockets.syncDocket(orgA, linkId), FIRST_ENTRIES);
  const first = await lib.db.withOrg(orgA, (db) => lib.dockets.docketsFor(db, ids.matter));
  assert.equal(first[0].case_name, "Acme Robotics v. Harbor Steel");
  const imported = await lib.db.withOrg(orgA, (db) => db.query<{ n: number }>("SELECT count(*)::int AS n FROM docket_entries WHERE link_id = $1 AND document_id IS NOT NULL", [linkId]));
  assert.equal(imported.rows[0].n, FIRST_IMPORT);
  const quiet = await lib.db.withOrg(orgA, (db) => db.query("SELECT 1 FROM notifications WHERE kind = 'docket'"));
  assert.equal(quiet.rows.length, 0);

  entries = [...entries, entry(FIRST_ENTRIES + 1, "Order granting motion to dismiss")];
  assert.equal(await lib.dockets.syncDocket(orgA, linkId), 1);
  assert.equal(await lib.dockets.syncDocket(orgA, linkId), 0);
  const added = await lib.db.withOrg(orgA, (db) =>
    db.query<{ filename: string; text: string }>(
      `SELECT d.filename, p.text FROM docket_entries e JOIN documents d ON d.id = e.document_id JOIN document_pages p ON p.document_id = d.id
        WHERE e.link_id = $1 AND e.entry_number = $2`,
      [linkId, FIRST_ENTRIES + 1],
    ),
  );
  assert.ok(added.rows[0].filename.startsWith("1 24-cv-00123 - 13 - Order granting motion"));
  assert.ok(added.rows[0].text.includes("Order granting motion to dismiss"));
  const told = await lib.db.withOrg(orgA, (db) => db.query<{ user_id: string; title: string }>("SELECT user_id, title FROM notifications WHERE kind = 'docket'"));
  assert.deepEqual(told.rows.map((r) => r.user_id).sort(), [lee, sam].sort());
  assert.ok(told.rows[0].title.includes("Acme Robotics v. Harbor Steel"));

  // When the docket entries API is closed to this token, RECAP search is used instead.
  entriesDenied = true;
  entries = [...entries, entry(FIRST_ENTRIES + TWO, "Answer to complaint")];
  assert.equal(await lib.dockets.syncDocket(orgA, linkId), 1);
  assert.ok(calls.some((c) => c.startsWith("/api/rest/v4/search/")));
  entriesDenied = false;
});

test("only people who can edit a matter's Vault can link a docket, and other firms cannot see it", opts, async () => {
  const body = { docket: DOCKET, vaultId: ids.vault };
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.dockets.linkDocket(db, orgA, walled, ids.matter, body)), "not found");
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.dockets.linkDocket(db, orgA, sam, ids.matter, body)), "");
  await rejectsWith(lib.db.withOrg(orgB, (db) => lib.dockets.linkDocket(db, orgB, outsider, ids.matter, body)), "not found");
  const other = await lib.db.withOrg(orgB, (db) => db.query("SELECT 1 FROM docket_links"));
  assert.equal(other.rows.length, 0);
  const link = (await lib.db.withOrg(orgA, (db) => lib.dockets.docketsFor(db, ids.matter)))[0];
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.dockets.unlinkDocket(db, orgA, sam, "member", link.id)), "only the person");
  await lib.db.withOrg(orgA, (db) => lib.dockets.unlinkDocket(db, orgA, lee, "owner", link.id));
  assert.equal((await lib.db.withOrg(orgA, (db) => lib.dockets.docketsFor(db, ids.matter))).length, 0);
});
