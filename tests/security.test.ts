// Security and trust: CSP, rate limits on costly routes, error reports without client text, CSP report lines.
// Run: npm test (no database needed)
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const PER_PERSON = 20;
const PER_FIRM = 120;
const MINUTE_MS = 60_000;
const BURST = 100;
const HALF_MINUTE_S = 30;
const MINUTE_S = 60;
const HALF_MINUTE_MS = 30_000;
const TOO_MANY = 429;
const SERVER_ERROR = 500;

test("CSP: nonce scripts only, no framing except Word, and report-only until turned on", async () => {
  const csp = await import("../lib/csp");
  const page = csp.buildCsp("abc", "/chat");
  assert.ok(page.includes("script-src 'self' 'nonce-abc' 'strict-dynamic'"));
  assert.ok(!page.includes("unsafe-eval"));
  assert.ok(page.includes("frame-ancestors 'none'"));
  assert.ok(page.includes("object-src 'none'"));
  assert.ok(page.includes("report-uri /api/csp-report"));
  const word = csp.buildCsp("abc", "/word/signin");
  assert.ok(word.includes("frame-ancestors 'self' https://*.officeapps.live.com"));
  assert.ok(!csp.isWordPath("/wordsmith"));
  assert.ok(csp.isWordPath("/outlook"));
  assert.ok(!csp.isWordPath("/outlooks"));
  delete process.env.CSP_ENFORCE;
  assert.equal(csp.cspHeaderName(), "Content-Security-Policy-Report-Only");
  process.env.CSP_ENFORCE = "on";
  assert.equal(csp.cspHeaderName(), "Content-Security-Policy");
  delete process.env.CSP_ENFORCE;
});

test("CSP reports become one line without query strings, and floods are capped", async () => {
  const { cspReportLine } = await import("../lib/csp-report");
  const line = cspReportLine(
    JSON.stringify({ "csp-report": { "document-uri": "https://app.test/vault/1?q=client+secret", "violated-directive": "script-src", "blocked-uri": "https://evil.test/x.js?token=abc" } }),
    0,
  );
  assert.equal(line, "csp report-only: script-src blocked https://evil.test/x.js on https://app.test/vault/1");
  const modern = cspReportLine(JSON.stringify([{ type: "csp-violation", body: { documentURL: "https://app.test/chat", effectiveDirective: "img-src", blockedURL: "inline", disposition: "enforce" } }]), 0);
  assert.equal(modern, "csp blocked: img-src blocked inline on https://app.test/chat");
  assert.equal(cspReportLine("not json", 0), null);
  const forged = cspReportLine(JSON.stringify({ "csp-report": { "violated-directive": "img-src\ncsp blocked: fake line\r", "blocked-uri": "inline" } }), 0);
  assert.equal(forged?.includes("\n") || forged?.includes("\r"), false, "line breaks are removed");
  const lines = Array.from({ length: BURST }, () => cspReportLine(JSON.stringify({ "csp-report": { "violated-directive": "x" } }), MINUTE_MS));
  assert.ok(lines.filter(Boolean).length < BURST, "at most a set number of lines per minute");
});

test("rate limits: costly routes only, per person and per firm, and other firms are not affected", async () => {
  const costly = await import("../lib/costly");
  const id = randomUUID();
  assert.ok(costly.isCostly("POST", `/api/chats/${id}/stream`));
  assert.ok(costly.isCostly("POST", "/api/chats"));
  assert.ok(costly.isCostly("POST", `/api/demand-sections/${id}/draft`));
  assert.ok(!costly.isCostly("GET", "/api/chats"));
  assert.ok(!costly.isCostly("POST", "/api/vaults"));

  const firmA = randomUUID();
  const firmB = randomUUID();
  const keys = (person: string, firm: string) => [
    { key: `p:${person}`, limit: PER_PERSON },
    { key: `f:${firm}`, limit: PER_FIRM },
  ];
  const now = 1_000_000;
  const waits = Array.from({ length: BURST }, () => costly.take(keys("alice", firmA), now));
  assert.equal(waits.filter((w) => w === 0).length, PER_PERSON, "one person gets 20 a minute");
  assert.equal(waits[PER_PERSON], MINUTE_S);
  assert.equal(costly.take(keys("bob", firmB), now), 0, "another firm is not slowed");
  assert.equal(costly.take(keys("alice", firmA), now + HALF_MINUTE_MS), HALF_MINUTE_S);
  assert.equal(costly.take(keys("alice", firmA), now + MINUTE_MS), 0, "the next minute starts fresh");

  const firmC = randomUUID();
  const people = Array.from({ length: PER_FIRM / PER_PERSON + 1 }, () => randomUUID());
  const firmWaits = people.flatMap((p) => Array.from({ length: PER_PERSON }, () => costly.take(keys(p, firmC), now)));
  assert.equal(firmWaits.filter((w) => w === 0).length, PER_FIRM, "the whole firm gets 120 a minute");
  const err = new costly.RateLimitError(HALF_MINUTE_S);
  assert.equal(err.status, TOO_MANY);
});

test("error reports carry no client text: no message, only our code locations and the route pattern", async () => {
  const report = await import("../lib/error-report");
  const secret = "Acme Corp merger with Jane Doe <jane@acme.test>";
  const err = Object.assign(new Error(`duplicate key: ${secret}`), { code: "23505" });
  err.stack = `Error: duplicate key: ${secret}\n    at saveThing (/srv/app/.next/server/chunks/123.js:10:5)\n    at async handler (/srv/app/.next/server/app/api/chats/route.js:4:2)`;
  const event = report.buildEvent(err, { route: `/api/chats/${randomUUID()}/stream?q=${encodeURIComponent(secret)}`, method: "POST", status: SERVER_ERROR });
  const text = JSON.stringify(event);
  assert.ok(!text.includes("Acme") && !text.includes("jane@") && !text.includes("duplicate key"), text);
  assert.equal(event.exception.values[0].type, "Error (23505)");
  assert.equal(event.transaction, "/api/chats/:id/stream");
  assert.ok(text.includes("/.next/server/chunks/123.js:10:5"));
  assert.deepEqual(report.parseDsn("https://pub123@o9.ingest.sentry.io/4567"), { url: "https://o9.ingest.sentry.io/api/4567/envelope/", key: "pub123" });
  assert.equal(report.parseDsn("not a dsn"), null);
});
