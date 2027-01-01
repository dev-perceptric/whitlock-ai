// Reading long case files to their end, dates as people see them, and citations that need a look.
// Claude and CourtListener are stubs.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { needsLook } from "../lib/citation-look";
import { datedLink, daysLeft, sentToday, today } from "../lib/typed-day";

process.env.ANTHROPIC_API_KEY = "sk-ant-test";
process.env.COURTLISTENER_TOKEN = "test";
process.env.COURTLISTENER_URL = "https://courtlistener.test";

const realFetch = globalThis.fetch;
type Reply = { text: string; stop?: string };
const stub: { claude: (content: string) => Reply; courts: () => Response } = { claude: () => ({ text: "{}" }), courts: () => new Response("", { status: 404 }) };
const sent: string[] = [];

async function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = String(input instanceof Request ? input.url : input);
  if (url.startsWith("https://courtlistener.test")) return stub.courts();
  if (!url.includes("/v1/messages")) return realFetch(input, init);
  const content = JSON.parse(String(init?.body)).messages[0].content as string;
  sent.push(content);
  const { text, stop } = stub.claude(content);
  const reply = { id: "msg_1", type: "message", role: "assistant", model: "stub", content: [{ type: "text", text }], stop_reason: stop ?? "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } };
  return new Response(JSON.stringify(reply), { status: 200, headers: { "Content-Type": "application/json" } });
}
before(() => {
  globalThis.fetch = fakeFetch as typeof fetch;
});
after(async () => {
  globalThis.fetch = realFetch;
  await (await import("../lib/db")).getPool().end();
});

const MARK = /Event \d+\./g;
const event = (quote: string, date = "2024-03-04") => ({ date, dateText: date, description: quote, people: [], issue: "", quote });
const readMarks = (content: string) => JSON.stringify({ entities: [], events: (content.match(MARK) ?? []).map((q) => event(q)) });

test("a long file is read to its end", async () => {
  const { findFacts } = await import("../lib/facts");
  const PAGES = 200;
  const pages = Array.from({ length: PAGES }, (_, i) => `Event ${i + 1}. `.padEnd(2_000, "word "));
  stub.claude = (content) => ({ text: readMarks(content) });
  const { events } = await findFacts("deposition.pdf", pages);
  assert.deepEqual(events.map((e) => e.page), pages.map((_, i) => i + 1));
  assert.ok(sent.length > 1);
});

test("a part with more facts than one answer holds is split", async () => {
  const { findFacts } = await import("../lib/facts");
  const text = Array.from({ length: 300 }, (_, i) => `Event ${i + 1}.`).join("\n");
  stub.claude = (content) => ((content.match(MARK) ?? []).length > 100 ? { text: '{"entities": [', stop: "max_tokens" } : { text: readMarks(content) });
  assert.equal((await findFacts("list.txt", [text])).events.length, 300);
});

test("a day that does not exist is saved as no date", async () => {
  const { findFacts } = await import("../lib/facts");
  stub.claude = () => ({ text: JSON.stringify({ entities: [], events: ["2024-02-30", "2024-03-XX", "2024-02-29"].map((d) => event("Event 1.", d)) }) });
  const { events } = await findFacts("a.txt", ["Event 1."]);
  assert.deepEqual(events.map((e) => [e.date, e.dateText]), [["", "2024-02-30"], ["", "2024-03-XX"], ["2024-02-29", "2024-02-29"]]);
});

test("a very long page is cut after a line, so no amount is split", async () => {
  const { chunkPages } = await import("../lib/medical-facts");
  const line = "03/14/2026 Visit $1,250.00\n";
  const page = line.repeat(50);
  const parts = chunkPages([page], 100).map((c) => c.pages[0]);
  assert.equal(parts.join(""), page);
  assert.ok(parts.every((p) => p.length <= 100 && p.endsWith("\n")));
  assert.equal(chunkPages(["x".repeat(250)], 100).length, 3);
});

test("today is the day where the person is", () => {
  const evening = new Date("2026-06-02T01:00:00Z");
  assert.equal(sentToday("2026-06-01", evening), "2026-06-01");
  assert.equal(sentToday("2026-06-03", evening), "2026-06-03");
  [null, "", "soon", "2026-05-01", "2026-06-09"].forEach((s) => assert.equal(sentToday(s, evening), "2026-06-02", String(s)));
  assert.equal(daysLeft("2026-06-01", "2026-06-01"), 0);
  assert.equal(daysLeft("2026-06-01", "2026-06-02"), -1);
  assert.equal(datedLink("/a", "2026-06-01"), "/a?today=2026-06-01");
  assert.equal(datedLink("/a?b=1", "2026-06-01"), "/a?b=1&today=2026-06-01");
  assert.match(today(), /^\d{4}-\d{2}-\d{2}$/);
});

test("the demand letter carries the date it was given", async () => {
  const { demandToDocx } = await import("../lib/demand-docx");
  const { default: JSZip } = await import("jszip");
  const injury = { matter_id: "", vault_id: null, stage: "drafting" as const, incident: "", incident_date: null, state: "", insurer: "", claim_number: "", policy_limit: null, sol_date: null, sol_done: false, revision: 0 };
  const file = await demandToDocx({ firm: "F", matter: "M", client: "C", injury, sections: [], citations: false, date: new Date("2026-06-01T00:00:00Z") });
  const xml = (await (await JSZip.loadAsync(file)).file("word/document.xml")?.async("string")) ?? "";
  assert.match(xml, /June 1, 2026/);
});

test("a citation needs a look unless it was found and nothing speaks against it", () => {
  const look = (status: string, support: Parameters<typeof needsLook>[0]["support"]) => needsLook({ status, support });
  assert.deepEqual([look("found", "supports"), look("found", null)], [false, false]);
  assert.ok((["partly", "does_not", "unclear", "failed"] as const).every((s) => look("found", s)));
  assert.ok(look("unknown", null));
});

test("a support check that fails is marked on its citation", async () => {
  const { checkCitations } = await import("../lib/citations");
  const text = "The rule is settled. Smith v. Jones, 123 F.3d 456 (1997).";
  const start = text.indexOf("123 F.3d");
  const row = { citation: "123 F.3d 456", start_index: start, end_index: start + 12, status: 200, clusters: [{ case_name: "Smith v. Jones", absolute_url: "/opinion/1/", date_filed: "1997-01-01", sub_opinions: ["https://x/opinions/99999999999/"] }] };
  let calls = 0;
  // The lookup works, then the opinion itself can't be fetched.
  stub.courts = () => (calls++ === 0 ? Response.json([row]) : new Response("", { status: 500 }));
  const { citations } = await checkCitations(text);
  assert.deepEqual(citations.map((c) => [c.status, c.support]), [["found", "failed"]]);
});

test("CourtListener problems reach the person in plain words", async () => {
  const { clFetch } = await import("../lib/courtlistener");
  const { HttpError } = await import("../lib/errors");
  const shown = async (status: number) => {
    stub.courts = () => new Response("", { status });
    const err = await clFetch("/api/rest/v4/dockets/9/").catch((e: unknown) => e);
    assert.ok(err instanceof HttpError, "only an HttpError's words are shown");
    return [err.status, err.message];
  };
  assert.deepEqual(await shown(404), [404, "CourtListener has nothing under that number."]);
  assert.deepEqual(await shown(429), [429, "CourtListener's request limit has been reached. Try again later."]);
  assert.deepEqual(await shown(403), [502, "CourtListener returned 403."]);
});
