// Chat, plans, citations and translation: nothing is lost, cut or left out without a word.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import * as React from "react";
import type { Source } from "../lib/ai";
import { parseJson } from "../lib/parse-json";
import { carrySources, checkQuotes, goodQuotes, saidSoFar, tidyCitations } from "../lib/chat-answer";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;
delete process.env.COURTLISTENER_TOKEN;
// tsx compiles components with the classic JSX transform.
(globalThis as { React?: unknown }).React = React;

const src = (n: number, text: string): Source => ({ n, documentId: `d${n}`, vaultId: "v", filename: `F${n}.pdf`, page: 1, text, kind: "vault" });
const FAKE = "the Landlord may end this lease on ten days notice";
const lease = [src(1, "4.1 The Tenant shall pay the “Base Rent” of nine thousand dollars every month.")];

type Ask = { stream?: boolean; messages: { content: unknown }[] };
const asks: Ask[] = [];
/** What the fake AI writes. `hang` leaves the answer unfinished until the caller gives up. */
const say: { text: (ask: Ask) => string; hang: boolean } = { text: () => "", hang: false };
const EU_ARTICLE = `Article 4\nDefinitions\n${"(1) a term means a thing;\n".repeat(600)}(26) the last definition.`;

const event = (e: { type: string } & Record<string, unknown>) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`;
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", () => {
    if (req.url?.startsWith("/cellar/")) return void res.end(req.url.endsWith("RULING") ? `<p>JUDGMENT OF THE COURT</p><p>${"The Court finds so. ".repeat(700)}</p><p>THE END OF THE RULING</p>` : `<p>REGULATION</p>${EU_ARTICLE.split("\n").map((l) => `<p>${l}</p>`).join("")}`);
    if (req.url?.startsWith("/api/rest/v4/citation-lookup/")) {
      const text = new URLSearchParams(body).get("text") ?? "";
      assert.ok(text.length <= 64_000, "CourtListener refuses longer texts");
      const found = Array.from(text.matchAll(/\d+ F\.9th \d+/g), (m) => ({ citation: m[0], start_index: m.index, end_index: m.index + m[0].length, status: 404, clusters: [] }));
      return void res.end(JSON.stringify(found));
    }
    const ask = JSON.parse(body) as Ask;
    asks.push(ask);
    const text = say.text(ask);
    const head = { id: "m", type: "message", role: "assistant", model: "m", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 1 } };
    if (!ask.stream) return void res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ...head, content: [{ type: "text", text }], stop_reason: "end_turn" }));
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.write(event({ type: "message_start", message: head }) + event({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }) + event({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }));
    if (say.hang) return;
    res.end(event({ type: "content_block_stop", index: 0 }) + event({ type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } }) + event({ type: "message_stop" }));
  });
});

async function withAi<T>(text: string | ((a: Ask) => string), fn: () => Promise<T>, hang = false): Promise<T> {
  say.text = typeof text === "string" ? () => text : text;
  say.hang = hang;
  process.env.ANTHROPIC_API_KEY = "test";
  try {
    return await fn();
  } finally {
    delete process.env.ANTHROPIC_API_KEY;
  }
}

const org = randomUUID();
const user = randomUUID();
const VAULT = randomUUID();
const load = async () => ({
  db: await import("../lib/db"),
  chats: await import("../lib/chats"),
  runs: await import("../lib/chat-runs"),
  plans: await import("../lib/task-plans"),
  usage: await import("../lib/usage"),
  eu: await import("../lib/agent"),
  sources: await import("../lib/sources"),
  translate: await import("../lib/translate"),
  cites: await import("../lib/citations"),
  cl: await import("../lib/courtlistener"),
  library: await import("../lib/case-library"),
  history: await import("../lib/history"),
  fp: await import("../lib/firm-profile"),
  md: await import("../components/Markdown"),
});
let lib: Awaited<ReturnType<typeof load>>;

before(async () => {
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.ANTHROPIC_BASE_URL = root;
  process.env.EU_CELLAR_URL = `${root}/cellar`;
  process.env.COURTLISTENER_URL = root;
  lib = await load();
  if (!url) return;
  await (await import("../scripts/migrate")).migrate(url);
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Fix chat firm')", [org]);
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Fay', 'x')", [user, `${user}@example.com`]);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner')", [org, user]);
  await lib.db.withOrg(org, async (db) => {
    await db.query("INSERT INTO vaults (id, org_id, name, created_by) VALUES ($1, $2, 'Lease file', $3)", [VAULT, org, user]);
    const d = await db.query<{ id: string }>("INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status, page_count, char_count) VALUES ($1, $2, 'lease.txt', 'text/plain', 5, 'x', 'ready', 1, 60) RETURNING id", [org, VAULT]);
    await db.query("INSERT INTO document_pages (org_id, document_id, page_no, text) VALUES ($1, $2, 1, $3)", [org, d.rows[0].id, lease[0].text]);
    await db.query("INSERT INTO chunks (org_id, document_id, vault_id, page_no, seq, text) VALUES ($1, $2, $3, 1, 0, $4)", [org, d.rows[0].id, VAULT, lease[0].text]);
  });
});

after(async () => {
  delete process.env.ANTHROPIC_BASE_URL;
  server.closeAllConnections();
  server.close();
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = $1", [org]);
  });
  await lib.db.query("DELETE FROM users WHERE id = $1", [user]);
  await lib.db.getPool().end();
});

const newChat = (text: string, vault: string | null = VAULT) => lib.chats.createChat(org, user, vault, text, lib.sources.NO_SOURCES);
const send = (id: string, text: string, emit: Parameters<typeof lib.chats.streamMessage>[6] = () => undefined) => lib.usage.inOrg(org, () => lib.chats.streamMessage(org, user, id, text, "ask", null, emit), user);
const messages = async (id: string) => (await lib.chats.getChat(org, user, id))!.messages;
/** The renderer's elements as HTML, for plain tags only. */
function html(node: React.ReactNode): string {
  if (Array.isArray(node)) return node.map(html).join("");
  if (!React.isValidElement<{ children?: React.ReactNode }>(node)) return node === null || node === undefined || typeof node === "boolean" ? "" : String(node);
  return `<${String(node.type)}>${html(node.props.children)}</${String(node.type)}>`;
}
const draw = (text: string, known?: number[]) =>
  html(lib.md.Markdown(known ? { text, known: new Set(known), cite: (n, key) => React.createElement("button", { key }, n) } : { text }));

test("a table row with no divider yet shows as text", () => {
  for (const text of ["| Party | Term |", "Intro\n| Party |\n| a | b |\nAfter", "| a | b |\n| -", "# \u2028"]) assert.ok(draw(text).startsWith("<div"), text);
  assert.match(draw("| a | b |\n|---|---|\n| 1 | 2 |"), /<table>.*<td><span>2<\/span>/);
});

test("the page makes buttons of citations and leaves bracketed numbers as text", () => {
  const page = draw("Pay within [2] days **[1]**, or within **[2]** days [2].", [1, 2]);
  assert.equal(page.match(/<button>/g)?.length, 2);
  assert.match(page, /<button>1<\/button>/);
});

test("a draft keeps its bracketed numbers when the sources are renumbered", () => {
  const five = [1, 2, 3, 4, 5].map((n) => src(n, "x"));
  const text = "Pay within [30] days [4]. Give [5] days notice [2]. The cap is $[500], or $[2].";
  const r = tidyCitations(text, five);
  assert.equal(r.content, "Pay within [30] days [1]. Give [5] days notice [2]. The cap is $[500], or $[2].");
  assert.deepEqual(r.sources.map((s) => s.filename), ["F4.pdf", "F2.pdf"]);
  const again = carrySources([{ role: "assistant", content: "Old [1].", sources: [src(9, "y")].map((s) => ({ ...s, n: 1 })) }, { role: "assistant", content: "Give [1] days notice [1].", sources: [src(1, "x")] }]);
  assert.equal(again.history[1].content, "Give [1] days notice [2].");
});

test("a quote that was not found is reported again when a later answer repeats it", () => {
  const first = `The lease says “${FAKE}” [1].`;
  const bad = checkQuotes(first, lease, "What does it say?").bad;
  assert.deepEqual(bad, [FAKE]);
  const turn = { role: "assistant" as const, content: first, sources: lease, notes: { badQuotes: bad } };
  assert.deepEqual(checkQuotes(first, lease, saidSoFar("And again?", [turn])).bad, [FAKE]);
  assert.deepEqual(checkQuotes(first, lease, saidSoFar(`Is “${FAKE}” fair?`, [turn])).bad, [], "the person's own words");
  const good = "a quote that an earlier answer found";
  assert.deepEqual(goodQuotes(`“${good}” and “${FAKE}”`, [FAKE]), [good]);
});

test("a quote with a quoted term inside is checked", () => {
  assert.deepEqual(checkQuotes("“the Tenant shall pay the “Base Rent” of nine thousand dollars” [1]", lease, "").bad, []);
  assert.deepEqual(checkQuotes("“the Tenant shall never pay the “Base Rent” at all” [1]", lease, "").bad, ["the Tenant shall never pay the “Base Rent” at all"]);
});

test("chat reports a repeated quote in a thread", opts, async () => {
  const id = await newChat("What does the lease say about notice?");
  await withAi(`It says “${FAKE}” [1].`, async () => {
    await send(id, "What does the lease say about notice?");
    await send(id, "Say that again");
  });
  assert.deepEqual((await messages(id)).filter((m) => m.role === "assistant").map((m) => m.notes.badQuotes), [[FAKE], [FAKE]]);
});

test("tokens of a stopped answer are counted", opts, async () => {
  const id = await newChat("Long answer");
  const earlier = await lib.usage.usageSummary(org);
  const text = "word ".repeat(400);
  await withAi(text, () => send(id, "Long answer", (e) => void (e.type === "delta" && lib.runs.stopRun(id))), true);
  const last = (await messages(id)).at(-1);
  assert.equal(last?.notes.stopped, true);
  assert.equal((await lib.usage.usageSummary(org)).tokens - earlier.tokens, 100 + text.length / 4);
});

test("only a thread's first question is given a title", opts, async () => {
  const long = "Please explain in some detail what this lease says about the rent and when it is due";
  const id = await newChat(long);
  await withAi("Rent terms", async () => {
    await send(id, long);
    asks.length = 0;
    await send(id, `${long}, and then the deposit too`);
  });
  assert.equal(asks.length, 1, "one answer and no title");
  assert.equal((await lib.chats.getChat(org, user, id))?.chat.title, "Rent terms");
});

test("a note that is not saved is mentioned", opts, async () => {
  assert.equal(lib.fp.rememberCommand("Remember when the lease expires?"), null);
  const id = await newChat("Remember things", null);
  const told = async (text: string) => {
    await send(id, text);
    return (await messages(id)).at(-1)?.notes.memory;
  };
  assert.equal(await told("Remember that I like short answers"), undefined);
  assert.match((await told(`Remember that ${"x".repeat(400)}`)) ?? "", /only the first part/);
  await lib.db.withOrg(org, (db) => lib.fp.setMyMemory(db, org, user, false));
  assert.match((await told("Remember that I like tables")) ?? "", /turned off/);
  await lib.db.withOrg(org, (db) => lib.fp.setMyMemory(db, org, user, true));
});

const PLAN = { outside: { web: false, edgar: false, caselaw: false, eulaw: false, statutes: false }, speed: "standard" as const, allowed: { web: false, edgar: false, caselaw: false, eulaw: false, statutes: false } };
async function oneStepPlan(mode: "ask" | "draft") {
  const id = await newChat("Plan it");
  const plan = await lib.plans.createPlan(org, user, id, "What is the notice period?", { ...PLAN, mode });
  const steps = lib.plans.parseSteps([{ title: "Find the notice period" }, { title: "Write the answer" }]);
  await lib.plans.approvePlan(org, user, plan.id, steps);
  return { id, planId: plan.id };
}

test("a plan's answer says which quotes were not found, and keeps the mode that was picked", opts, async () => {
  const { id, planId } = await oneStepPlan("draft");
  // The first step finds a source, so the quotes have something to be checked against.
  await lib.db.withOrg(org, (db) => db.query("UPDATE task_plans SET sources = $2 WHERE id = $1", [planId, JSON.stringify(lease)]));
  await withAi(`- It says “${FAKE}” [1]`, () => lib.plans.runPlanJob(org, planId));
  const answer = (await messages(id)).at(-1);
  assert.equal(answer?.role, "assistant");
  assert.deepEqual(answer?.notes.badQuotes, [FAKE]);
  assert.equal(answer?.mode, "draft");
});

test("a plan whose answer was not posted posts it on the next run, once", opts, async () => {
  const { id, planId } = await oneStepPlan("ask");
  await lib.plans.runPlanJob(org, planId);
  const done = (await messages(id)).at(-1)!;
  await lib.db.withOrg(org, async (db) => {
    await db.query("UPDATE task_plans SET status = 'running', answer_id = NULL, finished_at = NULL WHERE id = $1", [planId]);
    await db.query("DELETE FROM messages WHERE id = $1", [done.id]);
  });
  await lib.plans.runPlanJob(org, planId);
  await lib.plans.runPlanJob(org, planId);
  const all = await messages(id);
  assert.equal(all.length, 2);
  assert.equal(all[1].content, done.content);
  assert.equal((await lib.plans.getPlan(org, user, planId)).status, "done");
  await lib.db.withOrg(org, (db) => db.query("UPDATE task_plans SET status = 'running' WHERE id = $1", [planId]));
  await lib.plans.planFailed(org, planId, "The server stopped.");
  assert.equal((await lib.plans.getPlan(org, user, planId)).status, "failed");
});

test("Stop ends the writing of a plan", opts, async () => {
  const id = await newChat("Plan it");
  const make = withAi("", () => lib.usage.inOrg(org, () => lib.plans.createPlan(org, user, id, "A big task", { ...PLAN, mode: "ask" }), user), true);
  const wait = async (): Promise<void> => (lib.runs.stopRun(id) ? undefined : (await new Promise((r) => setTimeout(r, 5)), wait()));
  await Promise.all([assert.rejects(make, /Stopped/), wait()]);
  assert.equal((await messages(id)).length, 0);
  assert.equal(lib.runs.isRunning(id), false);
});

test("long EU articles and rulings are read to the end", async () => {
  const read = (input: { celex: string; articles?: string[] }) => lib.eu.readEuLawTool.run(input as never, { addSource: () => 1 } as never);
  const article = await read({ celex: "32016R0679", articles: ["4", "200"] });
  assert.match(article.content, /the last definition/);
  assert.match(article.content, /no article 200/);
  assert.match((await read({ celex: "RULING" })).content, /THE END OF THE RULING/);
});

test("a citation check reads a long document to the end", async () => {
  process.env.COURTLISTENER_TOKEN = "t";
  try {
    const cite = "1 F.9th 1";
    const edge = `${"a ".repeat(29_998)}${cite} `;
    const text = `${edge}${"b ".repeat(110_000)}999 F.9th 999`;
    const hits = await lib.cl.lookupCitations(text);
    assert.deepEqual(hits.map((h) => text.slice(h.start, h.end)), [cite, "999 F.9th 999"]);
  } finally {
    delete process.env.COURTLISTENER_TOKEN;
  }
});

test("a reporter the library has never seen still looks like a citation", () => {
  const like = (text: string) => lib.library.citationsIn(text).filter(lib.library.looksLikeReporter).map((c) => c.citation);
  assert.deepEqual(like("See 12 Cal. App. 4th 345 and 77 N.E.2d 12."), ["12 Cal. App. 4th 345", "77 N.E.2d 12"]);
  assert.deepEqual(like("We sold 40 Blue Widgets 12 times on 5 Jan. 2024 under 29 C.F.R. 1910 and 100 Harv. L. Rev. 1."), []);
});

test("translation works with an AI key", async () => {
  const out = await withAi(JSON.stringify({ translations: ["Hello"] }), () => lib.translate.translatePassage("Bonjour", "en"));
  assert.equal(out, "Hello");
  assert.equal(asks.at(-1)?.stream, true);
});

test("odd input: a day that does not exist, and a NUL character", () => {
  assert.equal(lib.history.readFilters({ from: "2026-02-30", to: "2024-02-29" }).from, "");
  assert.equal(lib.history.readFilters({ to: "2024-02-29" }).to, "2024-02-29");
  assert.deepEqual(parseJson(JSON.stringify({ message: "a\u0000b", list: ["\u0000c"] })), { message: "ab", list: ["c"] });
  assert.throws(() => parseJson("{"));
});
