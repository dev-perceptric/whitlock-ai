// Case law, EU law, US Code and CFR, and the citation check, against a local fake of each service.
// Run: npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";

const OK = 200;
const NOT_FOUND = 404;
const UNAUTHORIZED = 401;
const FOUND = 200;
const MISSING = 404;
const TWO = 2;
const THREE = 3;
const OPINION_ID = 11;
const says = (text: string) => (err: Error) => err.message.includes(text);

const TOKEN = "test-cl-token";
const BRIEF =
  "The court must read the contract as a whole. Smith v. Jones, 100 U.S. 1 (1990). " +
  "A party cannot rely on a fake case. Doe v. Roe, 999 F.9th 999 (2030).\n\n" +
  "Courts apply the plain meaning. Brown v. Green, 200 U.S. 2 (1995).";

const GDPR = `<html><body><p>Regulation (EU) 2016/679 of the European Parliament</p><p>Whereas:</p><p>(1) The protection of natural persons...</p>
<p class="oj-ti-art">Article 1</p><p>Subject-matter and objectives</p><p>This Regulation lays down rules.</p>
<p class="oj-ti-art">Article 6</p><p>Lawfulness of processing</p><p>Processing shall be lawful only if consent is given.</p>
<p class="oj-ti-art">Article 28</p><p>Processor</p><p>The processor shall act only on documented instructions.</p></body></html>`;

const seen: { path: string; auth: string; body: string }[] = [];

function reply(res: http.ServerResponse, status: number, body: unknown, type = "application/json") {
  res.writeHead(status, { "Content-Type": type }).end(typeof body === "string" ? body : JSON.stringify(body));
}

const routes: Record<string, (u: URL, body: string, auth: string) => [number, unknown, string?]> = {
  "/cl/api/rest/v4/search/": (u, _b, auth) =>
    auth !== `Token ${TOKEN}`
      ? [UNAUTHORIZED, {}]
      : [
          OK,
          {
            results: [
              {
                caseName: "Smith v. Jones",
                court: "Supreme Court",
                dateFiled: "1990-01-01",
                absolute_url: "/opinion/1/smith-v-jones/",
                citation: ["100 U.S. 1"],
                opinions: [{ id: OPINION_ID, snippet: `the <mark>${u.searchParams.get("q")}</mark> rule` }],
              },
              { caseName: "No opinion", absolute_url: "/x/", opinions: [] },
            ],
          },
        ],
  "/cl/api/rest/v4/opinions/11/": () => [OK, { plain_text: "The contract is read as a whole.", cluster: "https://www.courtlistener.com/api/rest/v4/clusters/5/" }],
  "/cl/api/rest/v4/clusters/5/": () => [OK, { case_name: "Smith v. Jones", absolute_url: "/opinion/1/smith-v-jones/" }],
  "/cl/api/rest/v4/citation-lookup/": (_u, body) => {
    const text = new URLSearchParams(body).get("text") ?? "";
    const at = (s: string) => text.indexOf(s);
    return [
      OK,
      [
        { citation: "100 U.S. 1", start_index: at("100 U.S. 1"), end_index: at("100 U.S. 1") + "100 U.S. 1".length, status: FOUND, clusters: [{ case_name: "Smith v. Jones", absolute_url: "/opinion/1/smith-v-jones/", date_filed: "1990-01-01", sub_opinions: ["https://www.courtlistener.com/api/rest/v4/opinions/11/"] }] },
        { citation: "999 F.9th 999", start_index: at("999 F.9th"), end_index: at("999 F.9th") + "999 F.9th 999".length, status: MISSING, clusters: [] },
        { citation: "200 U.S. 2", start_index: at("200 U.S. 2"), end_index: at("200 U.S. 2") + "200 U.S. 2".length, status: FOUND, clusters: [{ case_name: "Acme Corp. v. Widget Co.", absolute_url: "/opinion/2/acme/", date_filed: "1995-01-01" }] },
      ],
    ];
  },
  "/gpo/search": (u, body) => {
    const q = (JSON.parse(body) as { query: string }).query;
    return [
      OK,
      {
        results: [
          { title: `Hit for ${q}`, packageId: "USCODE-2024-title15", granuleId: "USCODE-2024-title15-chap2B-sec78m", dateIssued: "2024-12-31", key: u.searchParams.get("api_key") },
        ],
      },
    ];
  },
  "/gpo/packages/USCODE-2024-title15/granules/USCODE-2024-title15-chap2B-sec78m/htm": () => [OK, "<html><p>§78m. Periodical and other reports</p></html>", "text/html"],
  "/sparql": (u) => {
    const q = u.searchParams.get("query") ?? "";
    return [OK, { results: { bindings: [{ celex: { value: "32016R0679" }, title: { value: `General Data Protection Regulation#${q.includes('"personal"') ? "match" : "nomatch"}` }, date: { value: "2016-04-27" } }] } }];
  },
  "/cellar/32016R0679": () => [OK, GDPR, "application/xhtml+xml"],
};

const server = http.createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on("data", (c: Buffer) => chunks.push(c));
  req.on("end", () => {
    const u = new URL(req.url ?? "/", "http://x");
    const body = Buffer.concat(chunks).toString("utf8");
    const auth = String(req.headers.authorization ?? "");
    seen.push({ path: u.pathname + u.search, auth, body });
    const handler = routes[u.pathname];
    if (!handler) return reply(res, NOT_FOUND, {});
    const [status, out, type] = handler(u, body, auth);
    return reply(res, status, out, type);
  });
});

type Lib = {
  cl: typeof import("../lib/courtlistener");
  gpo: typeof import("../lib/govinfo");
  eu: typeof import("../lib/eulaw");
  cites: typeof import("../lib/citations");
  sources: typeof import("../lib/sources");
  orgs: typeof import("../lib/orgs");
};
let lib: Lib;

before(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.COURTLISTENER_URL = `${root}/cl/`;
  process.env.COURTLISTENER_TOKEN = TOKEN;
  process.env.GOVINFO_URL = `${root}/gpo`;
  process.env.GOVINFO_API_KEY = "test-gpo-key";
  process.env.EU_SPARQL_URL = `${root}/sparql`;
  process.env.EU_CELLAR_URL = `${root}/cellar`;
  delete process.env.ANTHROPIC_API_KEY;
  lib = {
    cl: await import("../lib/courtlistener"),
    gpo: await import("../lib/govinfo"),
    eu: await import("../lib/eulaw"),
    cites: await import("../lib/citations"),
    sources: await import("../lib/sources"),
    orgs: await import("../lib/orgs"),
  };
});

after(() => {
  server.close();
});

test("sources: anything not exactly true is off", () => {
  const s = lib.sources.pickSources({ web: true, caselaw: "yes", eulaw: 1, statutes: true, extra: true });
  assert.deepEqual(s, { web: true, edgar: false, caselaw: false, eulaw: false, statutes: true });
  assert.equal(lib.sources.anySource(lib.sources.NO_SOURCES), false);
  assert.equal(lib.orgs.switchForPath("/api/citations/check"), "caselaw");
});

test("case law: search and read send the token and return links", async () => {
  const hits = await lib.cl.searchCases('"whole contract"', { court: "scotus" });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].opinionId, "11");
  assert.equal(hits[0].citation, "100 U.S. 1");
  assert.equal(hits[0].url, "https://www.courtlistener.com/opinion/1/smith-v-jones/");
  assert.ok(!hits[0].snippet.includes("<mark>"));
  assert.ok(seen.some((s) => s.path.includes("court=scotus") && s.auth === `Token ${TOKEN}`));
  const op = await lib.cl.readOpinion("11");
  assert.equal(op.name, "Smith v. Jones");
  assert.ok(op.text.includes("read as a whole"));
  await assert.rejects(() => lib.cl.readOpinion("../users"), says("Not an opinion id"));
});

test("case law: without a token it says what to set", async () => {
  delete process.env.COURTLISTENER_TOKEN;
  try {
    assert.equal(lib.cl.caseLawConfigured(), false);
    await assert.rejects(() => lib.cl.searchCases("x"), says("COURTLISTENER_TOKEN"));
  } finally {
    process.env.COURTLISTENER_TOKEN = TOKEN;
  }
});

test("statutes: search and read the US Code", async () => {
  assert.equal(lib.gpo.citationFor("USCODE-2024-title42-chap7-subchapII-sec411"), "42 U.S.C. § 411");
  assert.equal(lib.gpo.citationFor("CFR-2026-title7-vol7-sec760-2202"), "7 C.F.R. § 760.2202");
  const hits = await lib.gpo.searchStatutes('"periodical reports"', "USCODE");
  assert.equal(hits[0].citation, "15 U.S.C. § 78m");
  assert.equal(hits[0].title, 'Hit for collection:USCODE "periodical reports"');
  assert.ok(seen.some((s) => s.path === "/gpo/search?api_key=test-gpo-key"));
  const sec = await lib.gpo.readSection(hits[0].sectionId);
  assert.ok(sec.text.includes("Periodical and other reports"));
  assert.equal(sec.url, "https://www.govinfo.gov/app/details/USCODE-2024-title15/USCODE-2024-title15-chap2B-sec78m");
  await assert.rejects(() => lib.gpo.readSection("USCODE-2024-title15/../../x"), says("Not a section id"));
});

test("EU law: search words are cleaned before they go in the query", async () => {
  assert.deepEqual(lib.eu.searchWords('Personal "data") } DROP; x'), ["personal", "data", "drop"]);
  const hits = await lib.eu.searchEuLaw("personal data");
  assert.equal(hits[0].celex, "32016R0679");
  assert.equal(hits[0].title, "General Data Protection Regulation - match");
  assert.equal(hits[0].url, "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679");
  assert.deepEqual(await lib.eu.searchEuLaw("!! ?"), []);
});

test("EU law: read picks the articles asked for", async () => {
  const some = await lib.eu.readEuLaw("32016R0679", ["6", "28"]);
  assert.deepEqual(
    some.parts.map((p) => p.label),
    ["Article 6", "Article 28"],
  );
  assert.equal(some.articles, THREE);
  assert.ok(some.parts[0].text.includes("consent is given"));
  assert.equal(some.parts[1].url, "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679#art_28");
  const first = await lib.eu.readEuLaw("32016R0679");
  assert.equal(first.parts.length, THREE);
  await assert.rejects(() => lib.eu.readEuLaw("../etc"), says("Not a CELEX"));
  assert.equal(lib.eu.articleNumber("Article 12a"), "12a");
  assert.equal(lib.eu.articleNumber("Article of association"), null);
});

test("citation check: finds made-up cases and names that do not match", async () => {
  const report = await lib.cites.checkCitations(BRIEF);
  assert.equal(report.citations.length, THREE);
  const [smith, fake, brown] = report.citations;
  assert.equal(smith.status, "found");
  assert.equal(smith.caseName, "Smith v. Jones");
  assert.ok(smith.claim.includes("Smith v. Jones, 100 U.S. 1"));
  assert.equal(fake.status, "not_found");
  assert.equal(fake.claim, "A party cannot rely on a fake case. Doe v. Roe, 999 F.9th 999 (2030).");
  assert.equal(brown.status, "name_mismatch");
  assert.equal(report.supportChecked, false);
  assert.ok(report.note.includes("Demo mode"));
  assert.equal(report.citations.filter((c) => c.status !== "found").length, TWO);
});

test("citation check: party names ignore words like Inc. and United States", () => {
  assert.deepEqual(lib.cites.partyWords("United States v. Acme Widgets, Inc."), ["acme", "widgets"]);
  assert.equal(lib.cites.nameMatches("as held in Acme,", "United States v. Acme Widgets, Inc."), true);
  assert.equal(lib.cites.nameMatches("as held in Brown,", "United States v. Acme Widgets, Inc."), false);
});
