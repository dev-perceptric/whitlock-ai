// Demand letters for injury matters: drafting with citations, editing, approval, undo, the
// check before sending, and the Word letter.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DemandSection, DemandSource } from "../lib/demand-check";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;

const orgA = randomUUID();
const orgB = randomUUID();
const lee = randomUUID();
const viewer = randomUUID();
const walled = randomUUID();
const outsider = randomUUID();
const BAD_REQUEST = 400;
const NOT_FOUND = 404;
const CONFLICT = 409;
const DRAFT = { tone: "standard" as const, instruction: "" };

type Lib = {
  db: typeof import("../lib/db");
  check: typeof import("../lib/demand-check");
  demand: typeof import("../lib/demand");
  facts: typeof import("../lib/facts");
  injury: typeof import("../lib/injury");
  vaults: typeof import("../lib/vaults");
  versions: typeof import("../lib/versions");
};
let lib: Lib;
const ids: Record<string, string> = {};
const fixture = (name: string) => fs.readFileSync(path.join(process.cwd(), "tests", "fixtures", "injury", name), "utf8");
const inA = <T>(fn: (db: import("../lib/db").Db) => Promise<T>) => lib.db.withOrg(orgA, fn);

async function fails(p: Promise<unknown>, status: number): Promise<void> {
  await assert.rejects(p, (err: Error & { status?: number }) => err.status === status);
}

/** An injury matter with its records read. */
async function newCase(name: string, files: string[]): Promise<{ matter: string; vault: string; docs: string[] }> {
  const { matter, vault } = await inA(async (db) => {
    const id = (await db.query<{ id: string }>("INSERT INTO matters (org_id, name, client, created_by) VALUES ($1, $2, 'Dana Reyes', $3) RETURNING id", [orgA, name, lee])).rows[0].id;
    await db.query("INSERT INTO matter_members (org_id, matter_id, user_id, role) VALUES ($1, $2, $3, 'lead')", [orgA, id, lee]);
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [orgA, id, walled, lee]);
    const c = await lib.injury.startInjuryCase(db, orgA, lee, id);
    await db.query("INSERT INTO vault_members (org_id, vault_id, user_id, role) VALUES ($1, $2, $3, 'view')", [orgA, c.vault_id, viewer]);
    await lib.injury.saveInjuryCase(db, orgA, lee, id, { incident: "A freight truck hit Dana Reyes from behind at a red light.", incident_date: "2026-03-14", insurer: "Harbor Mutual", policy_limit: "100000" });
    return { matter: id, vault: c.vault_id as string };
  });
  const docs = await files.reduce<Promise<string[]>>(async (prev, f) => {
    const done = await prev;
    const r = await lib.vaults.ingestBuffer({ orgId: orgA, userId: lee, vaultId: vault, filename: f, data: Buffer.from(fixture(f), "utf8") });
    assert.ok(r.ok && r.documentId, r.error);
    return [...done, r.documentId];
  }, Promise.resolve([]));
  await read(vault);
  return { matter, vault, docs };
}

async function read(vault: string): Promise<void> {
  await lib.facts.runFacts(orgA, await inA((db) => lib.facts.startFacts(db, orgA, lee, vault)));
}

const open = (matter: string, user = lee) => inA((db) => lib.demand.openDemand(db, orgA, user, matter));
const sectionOf = async (matter: string, key: string): Promise<DemandSection> => {
  const s = (await open(matter)).sections.find((x) => x.key === key);
  assert.ok(s);
  return s;
};
const draft = async (matter: string, key: string, input: Partial<{ tone: "standard" | "persuasive" | "concise"; instruction: string }> = {}) => {
  const s = await sectionOf(matter, key);
  return lib.demand.draftDemandSection(orgA, lee, s.id, { ...DRAFT, ...input, revision: s.revision });
};

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    check: await import("../lib/demand-check"),
    demand: await import("../lib/demand"),
    facts: await import("../lib/facts"),
    injury: await import("../lib/injury"),
    vaults: await import("../lib/vaults"),
    versions: await import("../lib/versions"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Demand firm A'), ($2, 'Demand firm B')", [orgA, orgB]);
  const people: [string, string, string, string][] = [
    [lee, "Lee", orgA, "owner"],
    [viewer, "Vic", orgA, "member"],
    [walled, "Wall", orgA, "admin"],
    [outsider, "Out", orgB, "owner"],
  ];
  await people.reduce(async (prev, [id, name, org, role]) => {
    await prev;
    await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1::uuid, $1::text || '@example.com', $2, 'x')", [id, name]);
    await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3)", [org, id, role]);
  }, Promise.resolve());
  ids.matter = (await newCase("Reyes v. Coastal Freight", ["er-note.txt", "therapy-record.txt", "hospital-bill.txt"])).matter;
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[lee, viewer, walled, outsider]]);
  await lib.db.getPool().end();
});

test("a new letter has five empty sections", opts, async () => {
  assert.deepEqual((await open(ids.matter, viewer)).sections, [], "someone who can only view does not start a letter");
  const d = await open(ids.matter);
  assert.deepEqual(d.sections.map((s) => s.key), ["liability", "treatment", "specials", "damages", "demand"]);
  assert.ok(d.sections.every((s) => s.status === "empty" && s.body === "" && !s.canUndo));
  assert.equal(d.amount, null);
  assert.deepEqual((await open(ids.matter)).sections.map((s) => s.id), d.sections.map((s) => s.id), "opening it again makes no copies");
  assert.deepEqual([(await open(ids.matter)).canEdit, (await open(ids.matter, viewer)).canEdit], [true, false]);
});

const source = (n: number): DemandSource => ({ documentId: `d${n}`, filename: `f${n}.txt`, version: 1, page: n, quote: `q${n}` });

test("citations are renumbered and unknown ones removed", opts, () => {
  const r = lib.check.renumber("A [5]. B [2][5]. C [99]. [CONFIRM: wage loss]", [1, 2, 3, 4, 5].map(source));
  assert.equal(r.text, "A [1]. B [2][1]. C . [CONFIRM: wage loss]");
  assert.deepEqual(r.sources, [source(5), source(2)]);
});

test("grouped citations are split, then checked like the others", opts, () => {
  const all = [1, 2, 3, 4, 5].map(source);
  assert.equal(lib.check.renumber("A [2, 1]. B [3-5]. C [57, 58]. D [1; 9]. E [2019-2020].", all).text, "A [1][2]. B [3][4][5]. C . D [2]. E [2019-2020].");
  assert.equal(lib.check.renumber("A [1–2] and [4 and 5].", all).text, "A [1][2] and [3][4].");
  assert.equal(lib.check.renumber("A [1-900]. B [5-3].", all).text, "A . B .");
});

test("a drafted section cites the page and quote it came from", opts, async () => {
  const s = await draft(ids.matter, "treatment");
  assert.equal(s.status, "draft");
  assert.match(s.body, /cervical strain.*\[\d+\]/);
  const cited = s.sources.find((x) => x.quote.includes("cervical strain"));
  assert.deepEqual([cited?.filename, cited?.page, cited?.version], ["er-note.txt", 1, 1]);
  assert.equal((await inA((db) => lib.injury.getInjuryCase(db, ids.matter)))?.stage, "drafting");
});

test("the specials table adds up in code, by provider", opts, async () => {
  const s = await draft(ids.matter, "specials");
  assert.match(s.body, /\| Mercy General Hospital \| March 14, 2026 \| \$1,250\.00 \[\d+\] \|/);
  assert.match(s.body, /\| Lakeside Physical Therapy \| May 20, 2026 \| \$540\.00 \[\d+\] \|/);
  assert.match(s.body, /\| \*\*Total\*\* \|  \| \*\*\$1,790\.00\*\* \|/);
  assert.equal(s.body.includes("{{BILLS}}"), false);
});

test("citations survive a new version of the file", opts, async () => {
  const { matter, vault, docs } = await newCase("New version", ["er-note.txt"]);
  const s = await draft(matter, "treatment");
  assert.ok(s.sources.length);
  await lib.versions.uploadVersion(orgA, lee, docs[0], new File(["Facility: Mercy General Hospital\n03/15/2026 Corrected visit note."], "er-note.txt", { type: "text/plain" }));
  await read(vault);
  const after = await open(matter);
  assert.deepEqual(after.sections.find((x) => x.key === "treatment")?.sources, s.sources);
  assert.equal(after.versions[docs[0]], 2);
  assert.equal(lib.check.changedFiles(after.sections, after.versions), 1);
});

test("saving over someone else's change is refused", opts, async () => {
  const s = await draft(ids.matter, "damages");
  const save = (body: string) => inA((db) => lib.demand.saveSection(db, orgA, lee, s.id, { body, revision: s.revision }));
  await save("First person's text.");
  await fails(save("Second person's text."), CONFLICT);
  await fails(lib.demand.draftDemandSection(orgA, lee, s.id, { ...DRAFT, revision: s.revision }), CONFLICT);
  await fails(inA((db) => lib.demand.undoSection(db, orgA, lee, s.id, s.revision)), CONFLICT);
  assert.equal((await sectionOf(ids.matter, "damages")).body, "First person's text.");
});

test("editing an approved section returns it to draft, and undo brings back the text and its approval", opts, async () => {
  const s = await draft(ids.matter, "liability");
  const act = (input: { body?: string; status?: "draft" | "approved" }, revision: number) => inA((db) => lib.demand.saveSection(db, orgA, lee, s.id, { ...input, revision }));
  const approved = await act({ status: "approved" }, s.revision);
  assert.equal(approved.status, "approved");
  const edited = await act({ body: "New text." }, approved.revision);
  assert.deepEqual([edited.status, edited.body, edited.sources, edited.canUndo], ["draft", "New text.", [], true]);
  const undone = await inA((db) => lib.demand.undoSection(db, orgA, lee, s.id, edited.revision));
  assert.deepEqual([undone.status, undone.body, undone.sources, undone.canUndo], ["approved", s.body, s.sources, false]);
  await fails(inA((db) => lib.demand.undoSection(db, orgA, lee, s.id, undone.revision)), BAD_REQUEST);
});

test("an empty section cannot be approved, and clearing one makes it empty", opts, async () => {
  const s = await sectionOf(ids.matter, "demand");
  await fails(inA((db) => lib.demand.saveSection(db, orgA, lee, s.id, { status: "approved", revision: s.revision })), BAD_REQUEST);
  const written = await inA((db) => lib.demand.saveSection(db, orgA, lee, s.id, { body: "Pay us.", revision: s.revision }));
  const cleared = await inA((db) => lib.demand.saveSection(db, orgA, lee, s.id, { body: "  ", revision: written.revision }));
  assert.equal(cleared.status, "empty");
});

test("walled people and other firms get a 404, and viewers cannot change the letter", opts, async () => {
  const s = await sectionOf(ids.matter, "treatment");
  const tries = (org: string, user: string) => [
    () => lib.db.withOrg(org, (db) => lib.demand.requireSection(db, user, s.id, "edit")),
    () => lib.demand.draftDemandSection(org, user, s.id, { ...DRAFT, revision: s.revision }),
    () => lib.db.withOrg(org, (db) => lib.demand.saveSection(db, org, user, s.id, { body: "x", revision: s.revision })),
    () => lib.db.withOrg(org, (db) => lib.demand.undoSection(db, org, user, s.id, s.revision)),
    () => lib.db.withOrg(org, (db) => lib.demand.setDemandAmount(db, org, user, ids.matter, "5")),
  ];
  const all = [...tries(orgA, walled), ...tries(orgB, outsider), ...tries(orgA, viewer), () => open(ids.matter, walled), () => lib.db.withOrg(orgB, (db) => lib.demand.openDemand(db, orgB, outsider, ids.matter))];
  await all.reduce(async (prev, t) => {
    await prev;
    await fails(t(), NOT_FOUND);
  }, Promise.resolve());
});

test("bills left out of the total stay out of the letter", opts, async () => {
  const { matter, vault } = await newCase("Left out", ["hospital-bill.txt", "collections-ledger.txt"]);
  const copy = (await inA((db) => lib.facts.listFacts(db, vault))).find((f) => f.filename === "collections-ledger.txt" && f.amount === "1250.00");
  assert.ok(copy);
  await inA((db) => lib.facts.setCounted(db, lee, copy.id, false));
  const s = await draft(matter, "specials");
  assert.match(s.body, /\*\*\$1,335\.00\*\*/);
  assert.equal(s.sources.some((x) => x.quote.includes("carried forward")), false);
});

test("a case with too many facts says how many the draft did not see", opts, async () => {
  const facts = Array.from({ length: 450 }, (_, i) => ({ id: String(i), kind: i < 30 ? "bill" : "visit", counted: true, happened_on: `2026-01-${String((i % 28) + 1).padStart(2, "0")}` }) as import("../lib/facts").Fact).sort((x, y) => (x.happened_on ?? "").localeCompare(y.happened_on ?? ""));
  const special = lib.demand.pickFacts(facts, "specials");
  assert.equal(special.shown.length, 400);
  assert.equal(special.leftOut, 50);
  assert.equal(special.shown.filter((f) => f.kind === "bill").length, 30, "every bill comes first in the specials section");
  const dates = special.shown.map((f) => f.happened_on ?? "");
  assert.deepEqual(dates, [...dates].sort(), "still in date order");
  assert.equal(lib.demand.pickFacts(facts.slice(0, 10), "treatment").leftOut, 0);
});

const section = (key: string, more: Partial<DemandSection> = {}): DemandSection => ({ id: key, key, title: key, position: 0, body: "Text [1].", sources: [source(1)], status: "approved", revision: 1, canUndo: false, ...more });
const READY = [section("treatment"), section("specials", { body: "Total $1,790.00 [1]" }), section("demand", { body: "We demand $85,000.00.", sources: [] })];
const FINE = { amount: 85_000, policyLimit: 100_000, specialsTotal: 1_790, unchecked: 0, changedFiles: 0 };

test("the check lists what is missing", opts, () => {
  const problems = (sections: DemandSection[], more: Partial<typeof FINE> | { amount: null } | { undated: number } = {}) => lib.check.demandChecks(sections, { ...FINE, ...more }).filter((c) => !c.ok).map((c) => c.text);
  assert.ok(problems([], { undated: 2 }).includes("2 bills in the total have no date, so please check they aren't from before the date of loss."));
  const swap = (key: string, more: Partial<DemandSection>) => READY.map((s) => (s.key === key ? { ...s, ...more } : s));
  assert.deepEqual(problems(READY), []);
  assert.equal(problems(READY, { amount: null }).length, 1);
  assert.match(problems(READY, { policyLimit: 50_000 })[0], /above the policy limit of \$50,000/);
  assert.match(problems(swap("treatment", { body: "", sources: [], status: "empty" }))[0], /treatment/);
  assert.match(problems(swap("treatment", { body: "Text [1]. [CONFIRM: wage loss]" }))[0], /1 \[CONFIRM\] note/);
  assert.match(problems(swap("treatment", { body: "Text.", sources: [] }))[0], /treatment.*no citations/i);
  assert.match(problems(swap("treatment", { status: "draft" }))[0], /treatment/);
  assert.match(problems(READY, { changedFiles: 2 })[0], /2 cited files/);
  assert.match(problems(READY, { unchecked: 3 })[0], /3 facts/);
  assert.match(problems(READY, { amount: 90_000 })[0], /\$90,000/, "the letter still states the old amount");
  assert.match(problems(READY, { specialsTotal: 1_335 })[0], /\$1,335/, "the bills changed after the section was drafted");
});

// ---------------------------------------------------------------------------
// With Claude (a stub of the API)
// ---------------------------------------------------------------------------

test("with Claude, the bills table is ours, made-up citations go, and the current draft keeps its citations", opts, async () => {
  const sent: { system: string; messages: { content: string }[] }[] = [];
  const realFetch = globalThis.fetch;
  const reply = "The bills are attached [1, 999][900-901].\n\n{{BILLS}}\n\nThey total $1,790.00.";
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    if (!String(input instanceof Request ? input.url : input).includes("/v1/messages")) return realFetch(input, init);
    sent.push(JSON.parse(String(init?.body)));
    const body = { id: "msg_1", type: "message", role: "assistant", model: "stub", content: [{ type: "text", text: reply }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } };
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  process.env.ANTHROPIC_API_KEY = "sk-ant-test";
  try {
    const s = await draft(ids.matter, "specials");
    assert.match(s.body, /^The bills are attached \[1\]\.\n\n\| Provider \|/);
    assert.match(s.body, /\*\*\$1,790\.00\*\* \|\n\nThey total \$1,790\.00\.$/);
    assert.match(sent[0].system, /at-fault party's insurance adjuster/);
    assert.match(sent[0].messages[0].content, /Harbor Mutual/);
    const again = await draft(ids.matter, "specials", { tone: "concise", instruction: "Mention the ambulance." });
    const prompt = sent[1].messages[0].content;
    assert.match(prompt, /<current_draft>\nThe bills are attached \[\d+\]\.\n\n\{\{BILLS\}\}/);
    assert.match(prompt, /Mention the ambulance\./);
    assert.equal(again.canUndo, true);
  } finally {
    delete process.env.ANTHROPIC_API_KEY;
    globalThis.fetch = realFetch;
  }
});

// ---------------------------------------------------------------------------
// The Word letter
// ---------------------------------------------------------------------------

const CASE: import("../lib/injury").InjuryCase = {
  matter_id: "m", vault_id: null, stage: "drafting", incident: "", incident_date: "2026-03-14", state: "", insurer: "Harbor & Sons Mutual", claim_number: "HM-1", policy_limit: null, sol_date: null, sol_done: false, revision: 0,
};
const LETTER = { firm: "Demand firm A", matter: "Reyes v. Coastal Freight", client: "Dana Reyes", injury: CASE, citations: true, date: new Date("2026-12-22T12:00:00Z") };

async function xmlOf(sections: DemandSection[], citations = true): Promise<string> {
  const { demandToDocx } = await import("../lib/demand-docx");
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(await demandToDocx({ ...LETTER, sections, citations }));
  return (await zip.file("word/document.xml")?.async("string")) ?? "";
}
// The words in a Word file. Matches ">Text<" inside a w:t tag; rejects an empty tag.
// https://regex101.com/?flavor=javascript&regex=%3Cw%3At%5B%5E%3E%5D%2A%3E%28%5B%5E%3C%5D%2B%29&flags=g&testString=%3Cw%3At%3EText%3C%2Fw%3At%3E%3Cw%3At%2F%3E
const WORDS_RE = /<w:t[^>]*>([^<]+)/g;
const wordsOf = (xml: string) => [...xml.matchAll(WORDS_RE)].map((m) => m[1]).join("");

test("the letter has a real specials table and its case details", opts, async () => {
  const table = "| Provider | Dates | Amount billed |\n| --- | --- | --- |\n| Mercy | March 14, 2026 | $1,250.00 [1] |\n| **Total** |  | **$1,250.00** |";
  const xml = await xmlOf([section("specials", { title: "Medical specials", body: `The bills:\n\n${table}\n\nPlease pay.` })]);
  assert.match(xml, /<w:tbl>/);
  const words = wordsOf(xml);
  assert.equal(words.includes("|"), false);
  assert.equal(words.includes("**"), false);
  for (const s of ["Demand firm A", "December 22, 2026", "Harbor &amp; Sons Mutual", "HM-1", "Dana Reyes", "March 14, 2026", "Medical specials", "Please pay."]) assert.ok(words.includes(s), s);
});

test("citations are numbered once through the whole letter", opts, async () => {
  const xml = await xmlOf([section("liability", { body: "First [1]." }), section("treatment", { body: "Second [1]. Again [2].", sources: [source(2), source(1)] })]);
  const words = wordsOf(xml);
  assert.match(words, /First \[1\]\./);
  assert.match(words, /Second \[2\]\. Again \[1\]\./);
  assert.match(xml, /<w:vertAlign w:val="superscript"\/>/);
  assert.equal(words.split("Sources").length, 2, "one list at the end");
  assert.match(words, /1\.\s*f1\.txt, page 1: “q1”2\.\s*f2\.txt, page 2: “q2”$/);
});

test("the plain copy has no citation marks", opts, async () => {
  const words = wordsOf(await xmlOf([section("damages", { body: "Pain [1]. [CONFIRM: wage loss]" })], false));
  assert.match(words, /Pain\. \[CONFIRM: wage loss\]/);
  assert.equal(words.includes("Sources"), false);
  assert.equal(words.includes("f1.txt"), false);
});

test("odd characters from a scanned page do not break the file", opts, async () => {
  const xml = await xmlOf([section("damages", { sources: [{ ...source(1), quote: "bad\u0001 & <quote>" }] })]);
  assert.equal(xml.includes("\u0001"), false);
  assert.match(wordsOf(xml), /bad &amp; &lt;quote&gt;/);
});

test("walled people cannot download the letter, and an empty one has nothing to download", opts, async () => {
  const { exportDemand } = await import("../lib/demand-docx");
  const get = (org: string, user: string, matter = ids.matter) => lib.db.withOrg(org, (db) => exportDemand(db, { orgId: org, userId: user, firm: "F", matterId: matter, citations: true, today: "2026-12-22" }));
  await fails(get(orgA, walled), NOT_FOUND);
  await fails(get(orgB, outsider), NOT_FOUND);
  assert.ok((await get(orgA, viewer)).file.length);
  const logged = await inA((db) => db.query("SELECT 1 FROM audit_events WHERE action = 'demand.exported' AND user_id = $1", [viewer]));
  assert.equal(logged.rows.length, 1);
  await fails(get(orgA, lee, (await newCase("No letter", [])).matter), BAD_REQUEST);
});
