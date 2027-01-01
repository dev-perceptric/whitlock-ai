// Compare to market: public contracts from SEC EDGAR (exhibit 10) are indexed by type and clause,
// a contract's terms are compared to them with links to public examples, and to the firm's own
// contracts from Vaults the person can see.
// Fake EDGAR search and archive servers answer through a fake fetch.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;
process.env.SEC_EFTS_URL = "https://efts.test";
process.env.SEC_ARCHIVES_URL = "https://archive.test";

const OK = 200;
const NOT_FOUND = 404;
const RUN_MIN = 100_000;
const RUN_MAX = 999_999;
const ONE_X = 1;
const TWO_X = 2;
const EXAMPLES = 3;
const PUBLIC_MSAS = 10;
const PER_TYPE = 50;
const FIRM_VISIBLE = 2;

const orgA = randomUUID();
const lee = randomUUID();
const walled = randomUUID();
const ids = { matter: "", vault: "", wallVault: "", doc: "", firm1: "", firm2: "", hidden: "" };
const run = String(randomInt(RUN_MIN, RUN_MAX));

/** The call fails with a message that holds this text. */
async function rejectsWith(p: Promise<unknown>, status: number): Promise<void> {
  await assert.rejects(p, (err: { status?: number }) => err.status === status);
}

const PAD_REPEAT = 6;
const PAD = "The parties agree to the terms below. Each party shall act in good faith and keep the other informed. ".repeat(PAD_REPEAT);

/** A services agreement whose cap on liability is `cap` (a multiple of fees, or "uncapped"). */
function msa(cap: number | "uncapped", law: string): string {
  const capLine =
    cap === "uncapped"
      ? "Each party shall have unlimited liability for its breach of this Agreement."
      : `In no event shall either party's total liability exceed ${cap === ONE_X ? "the" : `${cap} times the`} fees paid or payable in the twelve (12) months before the claim.`;
  return [
    "MASTER SERVICES AGREEMENT",
    PAD,
    capLine,
    `This Agreement shall be governed by the laws of the State of ${law}.`,
    "Customer shall pay each invoice within thirty (30) days.",
    "The initial term of this Agreement is three (3) years.",
  ].join("\n");
}

// Ten public MSAs: five at 1x fees, three at 2x, one at 3x and one uncapped.
const CAPS: (number | "uncapped")[] = ["1", "1", "1", "1", "1", "2", "2", "2", "3"].map(Number);
CAPS.push("uncapped");
const accession = (i: number) => `0000950170-26-${run.slice(0, -1)}${i}`;
const publicFiles = CAPS.map((cap, i) => ({ id: `${accession(i)}:msa${i}.htm`, cik: String(i + 1), cap }));

/** EDGAR full-text search hits: the MSAs, plus one that is not exhibit 10 and one that is not an MSA. */
function searchHits(q: string, from: string): unknown {
  if (!q.includes("master services agreement") || from !== "0") return { hits: { hits: [] } };
  const hit = (id: string, cik: string, type: string, desc: string) => ({
    _id: id,
    _source: { ciks: [cik.padStart("0000000000".length, "0")], display_names: [`ACME ${cik} INC (CIK ${cik.padStart("0000000000".length, "0")})`], form: "10-K", file_type: type, file_description: desc, file_date: "2026-03-02" },
  });
  return {
    hits: {
      hits: [
        ...publicFiles.map((f) => hit(f.id, f.cik, "EX-10.1", "Master Services Agreement")),
        hit(`${accession("0".length)}9:press.htm`, "99", "EX-99.1", "Press release"),
        hit(`0000950170-26-${run}:lease.htm`, "98", "EX-10.2", "Office lease"),
      ],
    },
  };
}

function archiveBody(path: string): string | null {
  const file = path.slice(path.lastIndexOf("/") + 1);
  const found = publicFiles.find((f) => f.id.endsWith(`:${file}`));
  if (found) return `<html><body><p>${msa(found.cap, "New York").replaceAll("\n", "</p><p>")}</p></body></html>`;
  if (file === "lease.htm") return `<html><body>OFFICE LEASE. The landlord leases the premises to the tenant. ${PAD}</body></html>`;
  return null;
}

const realFetch = globalThis.fetch;
const fakeFetch: typeof fetch = async (input) => {
  const u = new URL(String(input));
  if (u.host === "efts.test") return new Response(JSON.stringify(searchHits(u.searchParams.get("q") ?? "", u.searchParams.get("from") ?? "")), { status: OK, headers: { "content-type": "application/json" } });
  if (u.host === "archive.test") {
    const body = archiveBody(u.pathname);
    return body ? new Response(body, { status: OK, headers: { "content-type": "text/html" } }) : new Response("", { status: NOT_FOUND });
  }
  return realFetch(input);
};

type Lib = {
  db: typeof import("../lib/db");
  market: typeof import("../lib/market");
  values: typeof import("../lib/clause-values");
};
let lib: Lib;

async function addDoc(vault: string, name: string, text: string): Promise<string> {
  return lib.db.withOrg(orgA, async (db) => {
    const id = (
      await db.query<{ id: string }>(
        "INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status, doc_type) VALUES ($1, $2, $3, 'text/plain', 5, 'x', 'ready', 'Services Agreement') RETURNING id",
        [orgA, vault, name],
      )
    ).rows[0].id;
    await db.query("INSERT INTO document_pages (org_id, document_id, page_no, text) VALUES ($1, $2, 1, $3)", [orgA, id, text]);
    return id;
  });
}

before(async () => {
  if (!url) return;
  globalThis.fetch = fakeFetch;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = { db: await import("../lib/db"), market: await import("../lib/market"), values: await import("../lib/clause-values") };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Market firm')", [orgA]);
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1::uuid, $1::text || '@example.com', 'Lee', 'x'), ($2::uuid, $2::text || '@example.com', 'Wal', 'x')", [lee, walled]);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member'), ($1, $3, 'member')", [orgA, lee, walled]);
  await lib.db.withOrg(orgA, async (db) => {
    ids.vault = (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility) VALUES ($1, 'Deals', $2, 'firm') RETURNING id", [orgA, lee])).rows[0].id;
    ids.matter = (await db.query<{ id: string }>("INSERT INTO matters (org_id, name, created_by) VALUES ($1, 'Secret deal', $2) RETURNING id", [orgA, lee])).rows[0].id;
    ids.wallVault = (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'Secret', $2, 'firm', $3) RETURNING id", [orgA, lee, ids.matter])).rows[0].id;
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [orgA, ids.matter, walled, lee]);
  });
  ids.doc = await addDoc(ids.vault, "Test MSA.txt", msa(ONE_X, "Delaware"));
  ids.firm1 = await addDoc(ids.vault, "Vendor MSA 2025.txt", msa(TWO_X, "Delaware"));
  ids.firm2 = await addDoc(ids.vault, "Cloud MSA.txt", msa(TWO_X, "New York"));
  ids.hidden = await addDoc(ids.wallVault, "Secret MSA.txt", msa("uncapped", "Texas"));
});

after(async () => {
  globalThis.fetch = realFetch;
  if (!url) return;
  await lib.db.query("DELETE FROM market_contracts WHERE filing_id LIKE $1", [`%-26-${run.slice(0, -1)}%`]);
  await lib.db.query("DELETE FROM market_contracts WHERE filing_id LIKE $1", [`%-26-${run}%`]);
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = $1", [orgA]);
  });
  await lib.db.query("DELETE FROM jobs WHERE org_id = $1", [orgA]);
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[lee, walled]]);
  await lib.db.getPool().end();
});

test("the demo reader finds the cap on liability, law, payment days and term, each with its quote", opts, () => {
  const text = msa(TWO_X, "Delaware");
  const found = lib.values.demoValues(text);
  const by = (c: string) => found.find((v) => v.clause === c);
  assert.equal(by("liability_cap")?.text, "2x fees");
  assert.equal(by("liability_cap")?.num, TWO_X);
  assert.equal(lib.values.demoValues(msa(ONE_X, "Delaware")).find((v) => v.clause === "liability_cap")?.text, "1x fees");
  assert.equal(lib.values.demoValues(msa("uncapped", "Delaware")).find((v) => v.clause === "liability_cap")?.text, "Uncapped");
  assert.equal(by("governing_law")?.text, "Delaware");
  assert.equal(by("payment_days")?.text, "30 days");
  assert.equal(by("initial_term_months")?.text, "36 months");
  const flat = text.split("\n").join(" ");
  assert.ok(found.every((v) => flat.includes(v.quote)), "every quote is in the contract");
});

test("indexing keeps only exhibit 10 services agreements and skips ones already indexed", opts, async () => {
  const added = await lib.market.indexMarket(PER_TYPE);
  assert.equal(added, PUBLIC_MSAS, "the press release and the lease are left out");
  assert.equal(await lib.market.indexMarket(PER_TYPE), 0, "a second run adds nothing new");
  const counts = await lib.market.marketCounts();
  assert.ok((counts.find((c) => c.contract_type === "Services Agreement")?.contracts ?? 0) >= PUBLIC_MSAS);
});

test("a 1x fees cap is compared to public MSAs with links to three public examples", opts, async () => {
  const r = await lib.market.compareDocument(orgA, lee, ids.doc);
  assert.equal(r.contractType, "Services Agreement");
  assert.ok(r.publicIndexed);
  const cap = r.items.find((i) => i.clause === "liability_cap");
  assert.ok(cap?.market, "there is a public comparison");
  assert.equal(cap.yours.text, "1x fees");
  assert.ok(cap.market.summary.includes("public services agreements use 1x to 2x fees"), cap.market.summary);
  assert.equal(cap.market.examples.length, EXAMPLES);
  assert.ok(cap.market.examples.every((e) => e.link.startsWith("https://www.sec.gov/Archives/edgar/data/")), "links point at sec.gov");
  assert.ok(cap.market.examples.every((e) => e.text === "1x fees"), "the closest examples come first");
  assert.equal(cap.market.position, "usual");
});

test("the firm's own range shows next to the public range, from Vaults the person can see", opts, async () => {
  assert.ok((await lib.market.indexFirm(orgA)) >= FIRM_VISIBLE, "the firm reader reads the other contracts");
  const r = await lib.market.compareDocument(orgA, lee, ids.doc);
  const cap = r.items.find((i) => i.clause === "liability_cap");
  assert.ok(cap?.firm, "there is a firm comparison");
  assert.ok(cap.market, "and a public one");
  assert.equal(cap.firm.total, FIRM_VISIBLE + 1, "the two other MSAs plus the walled one, for someone who is not walled");
  assert.ok(cap.firm.examples.every((e) => e.link.startsWith(`/vault/`)), "firm examples link inside Whitlock");
  assert.ok(!cap.firm.examples.some((e) => e.link.includes(ids.doc)), "the contract is not compared with itself");
  assert.ok(cap.firm.summary.includes("of your firm's services agreements"), cap.firm.summary);
});

test("ethical walls carry over: a walled person sees no numbers from the walled matter", opts, async () => {
  const r = await lib.market.compareDocument(orgA, walled, ids.doc);
  const cap = r.items.find((i) => i.clause === "liability_cap");
  assert.equal(cap?.firm?.total, FIRM_VISIBLE);
  assert.ok(!cap?.firm?.buckets.some((b) => b.text === "Uncapped"), "the walled contract's value is left out");
  await rejectsWith(lib.market.compareDocument(orgA, walled, ids.hidden), NOT_FOUND);
});

test("the firm reader reads new and changed contracts once", opts, async () => {
  const pending = await lib.market.indexFirm(orgA);
  assert.equal(pending, 0, "everything was read during the comparisons");
  await lib.db.withOrg(orgA, (db) => db.query("UPDATE documents SET version = version + 1 WHERE id = $1", [ids.firm1]));
  assert.equal(await lib.market.indexFirm(orgA), 1, "a new version is read again");
  assert.equal(await lib.market.indexFirm(orgA), 0);
});

test("a contract that can't be read is skipped, and the ones after it are read", opts, async () => {
  await lib.db.withOrg(orgA, (db) => db.query("UPDATE documents SET version = version + 1 WHERE id = ANY($1::uuid[])", [[ids.firm1, ids.firm2]]));
  const failsOnce = { left: 1 };
  const read = async (text: string) => {
    if (failsOnce.left-- > 0) throw new Error("The AI declined this request.");
    return lib.values.demoValues(text);
  };
  assert.equal(await lib.market.indexFirm(orgA, read), 1, "the other contract is still read");
  const r = await lib.market.compareDocument(orgA, lee, ids.doc);
  assert.equal(r.firmPending, 0, "the skipped contract is not shown as still being read");
  await lib.db.withOrg(orgA, (db) => db.query("UPDATE clause_docs SET read_at = now() - interval '2 days' WHERE version = 0"));
  assert.equal(await lib.market.indexFirm(orgA), 1, "it is tried again a day later");
});
