// Finding a quote in a PDF, whose text comes in small pieces: words split across pieces,
// hyphens at line ends, curly quotes and joined letters must not stop a match.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findAll, findQuoteIn } from "../lib/pdf-find";

const marked = (items: string[], hits: ReturnType<typeof findAll>) => hits.map((h) => h.map((r) => items[r.item].slice(r.start, r.end)).join("|"));

test("a quote that runs over several pieces is marked in each", () => {
  const items = ["The Ten", "ant shall pay", " rent on the first", "day."];
  assert.deepEqual(marked(items, findAll(items, "Tenant shall pay rent")), ["Ten|ant shall pay|rent"]);
});

test("case, spaces, quote marks, line-end hyphens and joined letters are ignored", () => {
  assert.deepEqual(marked(["“Con\uFB01dential Infor-", "mation”  means"], findAll(["“Con\uFB01dential Infor-", "mation”  means"], '"confidential information" means')), ["Con\uFB01dential Infor|mation”  means"]);
  assert.equal(findAll(["Straße 5"], "strasse").length, 0, "no wrong match when letters differ");
});

test("every match is found, and matches in other alphabets work", () => {
  assert.equal(findAll(["notice and notice", "of NOTICE"], "notice").length, 3);
  assert.equal(findAll(["договор аренды"], "Договор").length, 1);
  assert.deepEqual(findAll(["abc"], "…"), [], "nothing to look for");
});

test("letters outside the basic range keep the marks in the right place", () => {
  const items = ["𝐀 fee of 5"];
  assert.deepEqual(marked(items, findAll(items, "fee of 5")), ["fee of 5"]);
});

test("a long quote that ends on the next page is found by how it starts", () => {
  const items = ["The Seller shall deliver all of the closing documents listed in"];
  const hit = findQuoteIn(items, "The Seller shall deliver all of the closing documents listed in Schedule 4 no later than noon");
  assert.ok(hit);
  assert.equal(findQuoteIn(items, "The Buyer shall pay"), null);
});
