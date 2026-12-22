// Playbook checks say plainly what was not checked, follow the review options, and read a firm's own playbook file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fitParagraphs, resultsFrom, reviewDocument } from "../lib/playbook-ai";
import { importRules } from "../lib/playbook-import";

delete process.env.ANTHROPIC_API_KEY;

const rule = (id: string, clause: string, extra = {}) => ({ id, clause, preferred: "", fallback: "", never: "", sample: "", ...extra });
const raw = (n: number, status: "meets" | "fallback" | "fails" | "missing", quote = "") => ({ rule: n, status, quote, reason: "Because.", find: "", replace: "" });

test("a rule the AI skipped needs review and is never called missing", () => {
  const r = resultsFrom([rule("a", "Term"), rule("b", "Indemnity")], [raw(1, "meets", "The term is two years.")], ["The term is two years."], 0);
  assert.deepEqual(r.map((x) => x.status), ["meets", "unchecked"]);
  assert.match(r[1].reason, /check this one yourself/i);
});

test("a clause that looks missing in a contract that was cut short needs review", () => {
  const r = resultsFrom([rule("a", "Indemnity")], [raw(1, "missing")], ["The term is two years."], 40);
  assert.equal(r[0].status, "unchecked");
  assert.match(r[0].reason, /last 40 paragraphs/);
});

test("a quote that is not in the contract is pointed out", () => {
  const r = resultsFrom([rule("a", "Term")], [raw(1, "meets", "The term is ten years.")], ["The term is two years."], 0);
  assert.match(r[0].reason, /not found word for word/);
  const same = resultsFrom([rule("a", "Term")], [raw(1, "meets", "The  term is \u201Ctwo\u201D years.")], ['The term is "two" years.'], 0);
  assert.doesNotMatch(same[0].reason, /not found/, "quote marks and spacing do not matter");
});

test("only whole paragraphs are sent, with a count of the ones left out", () => {
  const fit = fitParagraphs(["aaaa", "", "bbbb", "cccc"], 30);
  assert.ok(fit.text.includes("aaaa") && !fit.text.includes("cccc"));
  assert.equal(fit.leftOut, 2);
  assert.equal(fitParagraphs(["aaaa", "bbbb"], 10_000).leftOut, 0);
});

test("a check still runs with review options in demo mode", async () => {
  const r = await reviewDocument([rule("a", "Governing law")], "x.docx", ["Governing law is New York."], { strict: true, notes: "We act for the buyer." });
  assert.equal(r[0].status, "meets");
});

const GUIDE = `NDA playbook

Term of confidentiality
Preferred: Two years after disclosure.
Fallback: Up to three years.
Never: Perpetual duties.

Governing law
Standard: New York law.
Sample: This agreement is governed by the laws of New York.

Contact the partner with questions.`;

test("a firm's own playbook file becomes rules, each with the wording it came from", async () => {
  const { rules } = await importRules("nda-playbook.docx", [GUIDE]);
  assert.deepEqual(rules.map((r) => r.clause), ["Term of confidentiality", "Governing law"]);
  assert.equal(rules[0].fallback, "Up to three years.");
  assert.equal(rules[0].never, "Perpetual duties.");
  assert.equal(rules[1].preferred, "New York law.");
  assert.ok(rules.every((r) => GUIDE.includes(r.source)));
});

test("a file with nothing to read is refused in plain words", async () => {
  await assert.rejects(importRules("scan.pdf", ["  "]), /no text/i);
});
