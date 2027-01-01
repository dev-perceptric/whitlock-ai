// The case library: the bulk file reader, the loader, search, reading, and citation checks that
// use CourtListener's website only for what the library does not hold.
// A small fake of the bulk file store and of CourtListener's API answer over HTTP.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import pg from "pg";
import { citationKey, courtsFrom, loadCases, plainText, readRows } from "../scripts/load-cases";

const url = process.env.TEST_DATABASE_URL;
const packs = spawnSync("bzip2", ["--help"]).error === undefined;
const opts = { skip: (!url && "TEST_DATABASE_URL is not set") || (!packs && "bzip2 is not installed") };

const OK = 200;
const PARTIAL = 206;
const NOT_FOUND = 404;
const TOO_MANY = 429;
const TINY = 7;
const OLD = "2026-06-30";
const NEW = "2026-09-30";

type Cell = string | number | null;
const cell = (v: Cell) => (v === null ? "" : `"${String(v).replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`);
/** A bulk file the way CourtListener writes one. */
const csv = (rows: Record<string, Cell>[]) => [Object.keys(rows[0]).join(","), ...rows.map((r) => Object.values(r).map(cell).join(","))].join("\n") + "\n";

async function* inPieces(text: string, size: number): AsyncGenerator<Buffer> {
  const all = Buffer.from(text, "utf8");
  for (let i = 0; i < all.length; i += size) yield all.subarray(i, i + size);
}

const opinion = (id: number, cluster: number, type: string, over: Record<string, Cell>) => ({
  id, date_modified: `${NEW} 01:00:00`, type, plain_text: null, html: null, html_lawbox: null, html_columbia: null, html_anon_2020: null, xml_harvard: null, html_with_citations: null, cluster_id: cluster, ...over,
});
const cluster = (id: number, name: string, date: string, docket: number, cited: number, over: Record<string, Cell> = {}) => ({
  id, date_filed: date, slug: name.toLowerCase().replaceAll(" ", "-"), case_name_short: null, case_name: name, case_name_full: null, citation_count: cited, precedential_status: "Published", blocked: "f", docket_id: docket, ...over,
});

const TEXT = 'The "implied covenant" \\ of good faith\nlimits a party\'s discretion in ending a distribution contract.';
const bulk = (clusters: ReturnType<typeof cluster>[]): Record<string, string> => ({
  courts: csv([{ id: "scotus", full_name: "Supreme Court of the United States" }, { id: "ca2", full_name: "Court of Appeals for the Second Circuit" }, { id: "nysd", full_name: "District Court, S.D. New York" }]),
  dockets: csv([{ id: 1, court_id: "scotus" }, { id: 2, court_id: "ca2" }, { id: 3, court_id: "nysd" }]),
  "opinion-clusters": csv(clusters),
  citations: csv([
    { id: 1, volume: 100, reporter: "U.S.", page: 1, type: 1, cluster_id: 10 },
    { id: 2, volume: 50, reporter: "F.3d", page: 20, type: 1, cluster_id: 20 },
    { id: 3, volume: 60, reporter: "F. Supp. 2d", page: 30, type: 1, cluster_id: 30 },
  ]),
  opinions: csv([
    opinion(101, 10, "020lead", { plain_text: TEXT }),
    opinion(102, 10, "040dissent", { html_with_citations: "<p>I would hold that the implied covenant of good faith &amp; fair dealing does not reach this contract.</p>" }),
    opinion(201, 20, "010combined", { html: "<p>The implied covenant of good faith binds the seller.</p>" }),
    opinion(202, 21, "010combined", { plain_text: "A tariff schedule for imported steel." }),
    opinion(301, 30, "010combined", { plain_text: "A trial court on the implied covenant of good faith." }),
    opinion(401, 40, "010combined", { plain_text: "A sealed case about the implied covenant of good faith." }),
  ]),
});
const FIRST = [
  cluster(10, "Acme Corp. v. Widget Co.", "1990-05-01", 1, 900),
  cluster(20, "Baker v. Stone", "2015-03-02", 2, 4, { precedential_status: "Unpublished" }),
  cluster(21, "United States v. Steel", "2001-01-01", 2, 2),
  cluster(30, "Trial v. Court", "2010-01-01", 3, 1),
  cluster(40, "Sealed v. Sealed", "2012-01-01", 1, 1, { blocked: "t" }),
];

let files: Record<string, Buffer> = {};
const pack = (snapshot: string, clusters: typeof FIRST) => {
  for (const [name, text] of Object.entries(bulk(clusters))) files[`/bulk-data/${name}-${snapshot}.csv.bz2`] = spawnSync("bzip2", ["-c"], { input: text }).stdout;
};
let dropOnce = false;
let apiStatus = OK;
const asked: string[] = [];

const server = http.createServer((req, res) => {
  const u = new URL(req.url ?? "/", "http://x");
  if (u.searchParams.has("list-type")) {
    const prefix = `/${u.searchParams.get("prefix")}`;
    return res.writeHead(OK).end(Object.keys(files).filter((f) => f.startsWith(prefix)).map((f) => `<Key>${f.slice(1)}</Key>`).join(""));
  }
  if (u.pathname.startsWith("/bulk-data/")) {
    const file = files[u.pathname];
    const from = Number(String(req.headers.range).split("=")[1].split("-")[0]);
    res.writeHead(PARTIAL, { "Content-Range": `bytes ${from}-${file.length - 1}/${file.length}`, "Content-Length": file.length - from });
    if (dropOnce && u.pathname.includes("opinions-")) {
      dropOnce = false;
      return res.write(file.subarray(from, from + TINY), () => res.destroy());
    }
    return res.end(file.subarray(from));
  }
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    asked.push(u.pathname + decodeURIComponent(u.search) + decodeURIComponent(body.replaceAll("+", " ")));
    const send = (status: number, out: unknown) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(out));
    if (apiStatus !== OK) return send(apiStatus, {});
    if (u.pathname === "/api/rest/v4/search/")
      return send(OK, { results: [
        { caseName: "Newer v. Case", court: "New York Court of Appeals", dateFiled: "2026-12-01", citation: [], absolute_url: "/opinion/900/newer/", opinions: [{ id: 901, snippet: "implied covenant" }] },
        { caseName: "Acme Corp. v. Widget Co.", court: "Supreme Court", dateFiled: "1990-05-01", citation: ["100 U.S. 1"], absolute_url: "/opinion/10/acme/", opinions: [{ id: 101, snippet: "same case" }] },
      ] });
    if (u.pathname === "/api/rest/v4/opinions/901/") return send(OK, { id: 901, plain_text: "A newer opinion.", absolute_url: "/opinion/900/newer/", cluster: `http://${req.headers.host}/api/rest/v4/clusters/900/` });
    if (u.pathname === "/api/rest/v4/clusters/900/") return send(OK, { case_name: "Newer v. Case" });
    if (u.pathname === "/api/rest/v4/citation-lookup/") {
      const text = new URLSearchParams(body).get("text") ?? "";
      const start = text.indexOf("999 F.4th 999");
      return send(OK, start < 0 ? [] : [{ citation: "999 F.4th 999", start_index: start, end_index: start + "999 F.4th 999".length, status: NOT_FOUND, clusters: [] }]);
    }
    return send(NOT_FOUND, {});
  });
});

const schema = `cases_${randomUUID().replaceAll("-", "")}`;
const mine = url ? `${url}?options=${encodeURIComponent(`-c search_path=${schema},public`)}` : "";
let admin: pg.Client;
let lib: typeof import("../lib/case-library");
let law: typeof import("../lib/case-law");
let settings: { url?: string; token?: string };

before(async () => {
  if (opts.skip) return;
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.COURTLISTENER_URL = root;
  process.env.CASES_BULK_URL = root;
  settings = { url: process.env.DATABASE_URL, token: process.env.COURTLISTENER_TOKEN };
  process.env.COURTLISTENER_TOKEN = "test-token";
  // The library is shared by every firm, so this file keeps to tables of its own.
  process.env.DATABASE_URL = mine;
  admin = new pg.Client({ connectionString: mine });
  await admin.connect();
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.query(readFileSync("db/migrations/040_case_library.sql", "utf8"));
  lib = await import("../lib/case-library");
  law = await import("../lib/case-law");
});

after(async () => {
  server.closeAllConnections();
  server.close();
  if (opts.skip) return;
  await (await import("../lib/db")).getPool().end();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
  process.env.DATABASE_URL = settings.url;
});

test("bulk files: quotes, backslashes, line ends and empty values survive any split", async () => {
  const rows = [{ id: "1", a: 'He said "no", then left', b: null }, { id: "2", a: "ends in a slash \\", b: "two\nlines, one value" }, { id: "3", a: "", b: "§ 12 “fair”" }];
  for (const size of [1, 2, 3, TINY, 1000]) {
    const got: Record<string, string>[] = [];
    const count = await readRows(inPieces(csv(rows), size), (r) => void got.push({ id: r.get("id"), a: r.get("a"), b: r.get("b") }));
    assert.equal(count, rows.length);
    assert.deepEqual(got, rows.map((r) => ({ ...r, b: r.b ?? "" })), `in pieces of ${size}`);
  }
});

test("bulk files: a changed or cut-off file is an error, not missing cases", async () => {
  await assert.rejects(readRows(inPieces('a,b\n"1","2"\n', TINY), (r) => void r.get("court_id")), /no "court_id" column/);
  await assert.rejects(readRows(inPieces('a,b\n"1"\n', TINY), () => {}), /1 values, not 2/);
  await assert.rejects(readRows(inPieces('a,b\n"1","2', TINY), () => {}), /middle of a row/);
});

test("opinion text: tags go, paragraphs and symbols stay", () => {
  assert.equal(plainText("<p>Under &sect; 2 &amp; <em>Smith</em>,</p><p>a &lt; b &#8220;yes&#8221;.</p>"), "Under § 2 & Smith,\na < b “yes”.");
  assert.equal(plainText("one <<b>script>two</script> three <scr"), "one two three", "no part of a broken tag is left");
  assert.equal(citationKey("93", "F. Supp. 2d", "1201"), "93|fsupp2d|1201");
  assert.deepEqual(courtsFrom("scotus, CA2 scotus"), ["scotus", "ca2"]);
  assert.equal(courtsFrom("").length, 14);
});

test("before anything is loaded, every question goes to CourtListener", opts, async () => {
  const { hits, note } = await law.findCases("implied covenant");
  assert.equal(hits[0].name, "Newer v. Case");
  assert.equal(note, "");
});

test("load: keeps the courts asked for, leaves out blocked cases, and carries on after a lost connection", opts, async () => {
  pack(NEW, FIRST);
  files[`/bulk-data/opinions-2026-12-31.csv.bz2`] = Buffer.from("not finished uploading");
  // Half the bytes, then nothing: the download has to start again from where it stopped.
  dropOnce = true;
  const wait = global.setTimeout;
  global.setTimeout = ((fn: () => void, ms?: number, ...rest: unknown[]) => wait(fn, ms === 10_000 ? 0 : ms, ...rest)) as typeof setTimeout;
  try {
    await loadCases(mine, ["scotus", "ca2"]);
  } finally {
    global.setTimeout = wait;
  }
  assert.equal(dropOnce, false, "the connection was dropped");
  lib.forgetCoverage();
  assert.deepEqual((await lib.coverage()).map((c) => [c.id, c.through, c.opinions]), [["ca2", NEW, 2], ["scotus", NEW, 2]]);
  assert.match(lib.libraryNote(await lib.coverage()), /holds 4 opinions from 2 courts, through September 30, 2026/);
  const kept = await admin.query("SELECT id::int FROM case_library_opinions ORDER BY id");
  assert.deepEqual(kept.rows.map((r) => r.id), [101, 102, 201, 202]);
});

test("search: one result for each case, labels, phrases, courts and dates", opts, async () => {
  const all = { courts: ["scotus", "ca2"] };
  const hits = await lib.searchLibrary("implied covenant of good faith", all);
  assert.deepEqual(hits.map((h) => h.name), ["Acme Corp. v. Widget Co.", "Baker v. Stone (unpublished)"]);
  assert.equal(hits[0].opinionId, "101", "the court's opinion comes before the dissent");
  assert.equal(hits[0].citation, "100 U.S. 1");
  assert.match(hits[0].url, /\/opinion\/10\/acme/);
  assert.match(hits[0].snippet, /covenant/);
  assert.deepEqual((await lib.searchLibrary('"fair dealing"', all)).map((h) => h.name), ["Acme Corp. v. Widget Co. (dissenting opinion)"]);
  const found = async (q: string) => (await lib.searchLibrary(q, all)).map((h) => h.opinionId).sort();
  assert.deepEqual(await found("covenant implied"), ["101", "201"]);
  assert.deepEqual(await found('"covenant implied"'), [], "the words are there, in another order");
  assert.deepEqual(await found('"covenant of good faith"'), ["101", "201"], "a phrase with a small word in it");
  assert.deepEqual(await found('covenant -"distribution contract"'), ["102", "201"], "a phrase to leave out");
  assert.deepEqual(await found('covenant -"contract distribution"'), ["101", "201"], "only that phrase is left out, not its words");
  assert.deepEqual(await found('"fair dealing" OR "tariff schedule"'), ["102", "202"]);
  assert.deepEqual((await lib.searchLibrary("implied covenant", { courts: ["ca2"] })).map((h) => h.opinionId), ["201"]);
  assert.deepEqual((await lib.searchLibrary("implied covenant", { ...all, after: "2000-01-01" })).map((h) => h.opinionId), ["201"]);
  assert.deepEqual((await lib.searchLibrary("Steel", all)).map((h) => h.opinionId), ["202"], "a case's name can be searched");
  assert.deepEqual(await lib.searchLibrary("zebra", all), []);
});

test("search: CourtListener is asked only for what the library lacks", opts, async () => {
  asked.length = 0;
  const few = await law.findCases("implied covenant");
  assert.equal(asked.length, 1, "too few results of our own");
  assert.deepEqual(few.hits.map((h) => h.opinionId), ["101", "201", "901"], "no case twice");
  assert.match(few.note, /through 2026-09-30/);

  await admin.query("INSERT INTO case_library_clusters (id, court, name, snapshot) SELECT g, 'ca2', 'Extra ' || g, $1 FROM generate_series(50, 52) g", [NEW]);
  await admin.query("INSERT INTO case_library_opinions (id, cluster_id, court, text, words) SELECT g + 500, g, 'ca2', 'implied covenant', to_tsvector('english', 'implied covenant') FROM generate_series(50, 52) g");
  asked.length = 0;
  const enough = await law.findCases("implied covenant");
  assert.equal(asked.length, 0, "enough of our own");
  assert.match(enough.note, /State courts, trial courts and newer cases were not searched/);
  await law.findCases("implied covenant", { newest: true });
  await law.findCases("implied covenant", { court: "ca2 ny" });
  await law.findCases("implied covenant", { after: "2026-10-01" });
  assert.equal(asked.length, 3);
  await law.findCases("implied covenant", { court: "ca2" });
  assert.equal(asked.length, 3);
});

test("search: when CourtListener's limit is reached, our own results still come back and say so", opts, async () => {
  apiStatus = TOO_MANY;
  try {
    const { hits, note } = await law.findCases("implied covenant", { newest: true });
    assert.ok(hits.length > 0);
    assert.match(note, /could not be searched/);
    await assert.rejects(law.readCase("901"), /request limit/);
  } finally {
    apiStatus = OK;
  }
});

test("read: from the library, else from CourtListener once", opts, async () => {
  asked.length = 0;
  assert.equal((await law.readCase("101")).text, TEXT);
  assert.equal((await law.readCase("102")).name, "Acme Corp. v. Widget Co. (dissenting opinion)");
  assert.equal(asked.length, 0);
  assert.equal((await law.readCase("901")).text, "A newer opinion.");
  const requests = asked.length;
  assert.ok(requests > 0);
  assert.equal((await law.readCase("901")).name, "Newer v. Case");
  assert.equal(asked.length, requests, "the second read asks nobody");
  await assert.rejects(law.readCase("901; DROP"), /Not an opinion id/);
});

test("citations: ours are answered here and the rest are sent on, in the right places", opts, async () => {
  const known = "See Acme Corp. v. Widget Co., 100 U. S. 1 (1990); Baker v. Stone, 50 F.3d 20 (2d Cir. 2015).";
  asked.length = 0;
  assert.deepEqual((await law.lookupAll(known)).map((c) => [c.citation, c.status, c.cases[0].opinionId]), [["100 U. S. 1", "found", "101"], ["50 F.3d 20", "found", "201"]]);
  assert.equal(asked.length, 0);
  const text = `${known} But see Doe v. Roe, 999 F.4th 999 (2030).`;
  const all = await law.lookupAll(text);
  assert.deepEqual(all.map((c) => c.status), ["found", "found", "not_found"]);
  for (const c of all) assert.equal(text.slice(c.start, c.end), c.citation);
  assert.ok(!asked[0].includes("50 F.3d 20"), "a citation we answered is not sent");
});

test("citations: with no answer from CourtListener a missing case is unknown, never made up", opts, async () => {
  const token = process.env.COURTLISTENER_TOKEN;
  delete process.env.COURTLISTENER_TOKEN;
  try {
    assert.equal(await law.caseLawReady(), true, "the library alone is enough");
    const got = await law.lookupAll("Acme, 100 U.S. 1. Doe v. Roe, 777 F.3d 777. We sold 40 Blue Widgets 12 times.");
    assert.deepEqual(got.map((c) => [c.citation, c.status]), [["100 U.S. 1", "found"], ["777 F.3d 777", "unknown"]]);
    assert.match((await law.findCases("zebra")).note, /could not be searched/);
  } finally {
    process.env.COURTLISTENER_TOKEN = token;
  }
});

test("citations: one to a reporter we have never seen is listed as not checked", opts, async () => {
  const token = process.env.COURTLISTENER_TOKEN;
  delete process.env.COURTLISTENER_TOKEN;
  try {
    const got = await law.lookupAll("Acme, 100 U.S. 1. Lee v. Kim, 12 Cal. App. 4th 345. It was filed under 29 C.F.R. 1910.");
    assert.deepEqual(got.map((c) => [c.citation, c.status]), [["100 U.S. 1", "found"], ["12 Cal. App. 4th 345", "unknown"]]);
  } finally {
    process.env.COURTLISTENER_TOKEN = token;
  }
});

test("load again: new cases come in, removed ones go, and other courts are left alone", opts, async () => {
  files = {};
  pack(OLD, FIRST);
  pack("2026-12-31", [FIRST[0], FIRST[2], cluster(22, "Added v. Later", "2026-11-11", 2, 0)]);
  await admin.query("INSERT INTO case_library_clusters (id, court, name, snapshot) VALUES (77, 'cadc', 'Kept v. Kept', $1)", [NEW]);
  await loadCases(mine, ["scotus", "ca2"]);
  const left = await admin.query("SELECT id::int FROM case_library_clusters ORDER BY id");
  assert.deepEqual(left.rows.map((r) => r.id), [10, 21, 22, 77]);
  const opinions = await admin.query("SELECT id::int FROM case_library_opinions ORDER BY id");
  assert.deepEqual(opinions.rows.map((r) => r.id), [101, 102, 202]);
  await assert.rejects(loadCases(mine, ["nowhere"]), /No court has the id nowhere/);
});
