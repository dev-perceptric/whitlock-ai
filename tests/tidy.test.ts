import assert from "node:assert/strict";
import { test } from "node:test";
import { activityArea, byDay, plainAction, plainTarget } from "../lib/activity";
import { saysDate, shortText, sameWords } from "../lib/short-text";

// Screens show a detail once. These rules decide what counts as a repeat, so nothing else is ever dropped.

const bill = { description: "03/14/2026 Ground transport $980.00", happened_on: "2026-03-14", amount: "980.00" };
import { deadlineGroups, deadlineTone, whenText } from "../lib/deadline-groups";

test("a fact's text leaves out the date and the amount shown beside it", () => {
  assert.equal(shortText(bill), "Ground transport");
  assert.equal(shortText({ ...bill, description: "3/14/2026 - Emergency visit, level 4 $2,450.00", amount: "2450.00" }), "Emergency visit, level 4");
  assert.equal(shortText({ ...bill, description: "03/24/2026 First therapy visit.", happened_on: "2026-03-24", amount: null }), "First therapy visit.");
});

test("a date or an amount that says something else stays", () => {
  assert.equal(shortText({ ...bill, happened_on: "2026-03-15", amount: null }), bill.description, "another day");
  assert.equal(shortText({ ...bill, amount: "98.00" }), "Ground transport $980.00", "another amount");
  assert.equal(shortText({ ...bill, happened_on: null, amount: null }), bill.description, "no date to repeat");
  const inside = "Patient was seen on 04/20/2026 for a flare of neck pain.";
  assert.equal(shortText({ description: inside, happened_on: "2026-04-20", amount: null }), inside, "a date inside a sentence");
  assert.equal(shortText({ ...bill, description: "03/14/2026 $980.00" }), "03/14/2026 $980.00", "nothing would be left");
  assert.equal(shortText({ ...bill, description: "03/14/2026 Balance of $1,980.00" }), "Balance of $1,980.00", "the end of a bigger amount");
});

test("a quote that only repeats the text is a repeat", () => {
  assert.ok(sameWords("First therapy visit.", "  first  therapy visit "));
  assert.ok(!sameWords("First therapy visit.", "First therapy visit with Dr. Rao."));
});

test("every action gets an area and plain words", () => {
  assert.equal(activityArea("document.renamed"), "file");
  assert.equal(activityArea("document_set.start"), "draft");
  assert.equal(activityArea("chat.message"), "chat");
  assert.equal(activityArea("brand_new.thing"), "other");
  assert.equal(plainAction("document.renamed"), "Document renamed");
  assert.equal(plainAction("ai_key.set"), "AI key set");
  assert.equal(plainAction("sso.scim_token_created"), "Single sign-on SCIM token created");
});

test("a bare id is no use to a reader", () => {
  assert.equal(plainTarget("bc56dec7-b850-4904-8e82-487896897496"), "");
  assert.equal(plainTarget("lease.pdf"), "lease.pdf");
});

test("events group by day, in the order they came", () => {
  const at = (s: string) => ({ id: s, created_at: new Date(s) });
  const days = byDay([at("2026-12-22T09:00:00Z"), at("2026-12-22T01:00:00Z"), at("2026-12-20T23:00:00Z")], new Date("2026-12-22T12:00:00Z"));
  assert.deepEqual(days.map((d) => [d.label, d.items.length]), [["Today", 2], ["Sun, Dec 20", 1]]);
  assert.equal(byDay([at("2026-12-21T09:00:00Z")], new Date("2026-12-22T12:00:00Z"))[0].label, "Yesterday");
  assert.equal(byDay([at("2025-12-21T09:00:00Z")], new Date("2026-12-22T12:00:00Z"))[0].label, "Sun, Dec 21, 2025");
});

test("dates from every source sit in one list, late ones first and finished ones last", () => {
  const line = (kind: "court" | "records" | "contract" | "email", days_left: number, done = false) => ({ kind, days_left, done, id: `${kind}${days_left}` });
  const groups = deadlineGroups([line("court", 200), line("contract", 12), line("records", -3), line("email", 0), line("court", 5, true), line("contract", 30), line("email", 31)]);
  assert.deepEqual(groups.map((g) => [g.label, g.items.map((i) => i.id)]), [
    ["Late", ["records-3"]],
    ["Next 30 days", ["email0", "contract12", "contract30"]],
    ["Later", ["email31", "court200"]],
    ["Done", ["court5"]],
  ]);
  assert.deepEqual(deadlineGroups([]), []);
});

test("how far off a date is, in words and in color", () => {
  assert.deepEqual([-3, -1, 0, 1, 12].map(whenText), ["3 days late", "1 day late", "Today", "In 1 day", "In 12 days"]);
  assert.equal(deadlineTone({ kind: "court", days_left: 89, done: false }), "red");
  assert.equal(deadlineTone({ kind: "court", days_left: 90, done: false }), "amber");
  assert.equal(deadlineTone({ kind: "court", days_left: 180, done: false }), "");
  assert.equal(deadlineTone({ kind: "records", days_left: -1, done: false }), "red");
  assert.equal(deadlineTone({ kind: "records", days_left: 7, done: false }), "amber");
  assert.equal(deadlineTone({ kind: "records", days_left: 8, done: false }), "");
  assert.equal(deadlineTone({ kind: "contract", days_left: 30, done: false }), "amber");
  assert.equal(deadlineTone({ kind: "email", days_left: 31, done: false }), "");
  assert.equal(deadlineTone({ kind: "court", days_left: 2, done: true }), "green");
});

test("a contract term's own date isn't written twice", () => {
  assert.equal(saysDate("May 31, 2028", "2028-05-31"), true);
  assert.equal(saysDate("2028-05-31", "2028-05-31"), true);
  assert.equal(saysDate("31 May 2028", "2028-05-31"), true);
  assert.equal(saysDate("June 1, 2028", "2028-05-31"), false);
  assert.equal(saysDate("180 days before the end", "2027-02-10"), false);
  assert.equal(saysDate("May 31, 2028, or earlier if sold", "2028-05-31"), false);
  assert.equal(saysDate("", "2028-05-31"), false);
});
