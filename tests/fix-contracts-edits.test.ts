// How a person's picked edits are checked, and how the ones that could not be made are reported.
// No database needed. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { addEditCard, type Card } from "../lib/chat-answer";
import { resultsFrom } from "../lib/playbook-ai";
import { fullReview } from "../lib/full-review";
import { plannedEdit } from "../lib/redline";
import { MAX_EDITS, parseEdits, skippedList } from "../lib/redline-input";

delete process.env.ANTHROPIC_API_KEY;
const edit = (find = "a", replace = "b") => ({ find, replace, reason: "" });

test("more than 60 edits, and long ones, are fine; too many says so", () => {
  assert.equal(parseEdits(Array.from({ length: 61 }, () => edit())).length, 61);
  assert.equal(parseEdits([edit("x".repeat(6000), "y"), edit()]).length, 2);
  assert.throws(() => parseEdits(Array.from({ length: MAX_EDITS + 1 }, () => edit())), /That's 1001 edits/);
  assert.throws(() => parseEdits([]), /Pick at least one edit/);
  assert.throws(() => parseEdits([edit(), edit("")]), /Edit 2 doesn't say what text to change/);
  assert.deepEqual(parseEdits([{ ...edit(), paragraph: 3 }, { ...edit(), paragraph: "3" }]).map((e) => e.paragraph), [3, undefined]);
});

test("edits that could not be made are listed, and a file with none of them is refused", () => {
  assert.deepEqual(skippedList([null, "overlap", "missing"]), [{ index: 1, why: "overlap" }, { index: 2, why: "missing" }]);
  assert.throws(() => skippedList(["repeated", "repeated"]), /None of these edits could be made\. This wording is in the file more than once\./);
});

const SAME = "Notice is thirty (30) days.";

test("a planned edit keeps the paragraph it was written for", () => {
  assert.deepEqual(plannedEdit([SAME, "x", SAME], { ...edit("thirty (30)", "ten (10)"), paragraph: 2 }), { find: "thirty (30)", replace: "ten (10)", reason: "", found: true, paragraph: 2 });
  assert.deepEqual(plannedEdit([SAME, "x", SAME], edit("thirty (30)", "ten (10)")), { find: "thirty (30)", replace: "ten (10)", reason: "", found: false, why: "repeated" });
  const [r] = resultsFrom([{ id: "r1", clause: "Notice", preferred: "", fallback: "", never: "", sample: "" }], [{ rule: 1, status: "fails", quote: "", reason: "Long.", n: 3, find: "thirty (30)", replace: "ten (10)" }], [SAME, "x", SAME], 0);
  assert.equal(r.edit?.paragraph, 2);
});

test("the same wording in two paragraphs makes two edits on a card", () => {
  const cards: Card[] = [];
  const file = { documentId: "d", vaultId: "v", filename: "a.docx" };
  addEditCard(cards, file, [{ ...edit(), found: true, paragraph: 1 }]);
  addEditCard(cards, file, [{ ...edit(), found: true, paragraph: 4 }]);
  assert.equal(cards.length === 1 && cards[0].kind === "edits" && cards[0].edits.length, 2);
});

test("a full review fixes each number in its own paragraph, and says what was not read", async () => {
  const wrong = "Notice is thirty (20) days.";
  const review = await fullReview([wrong, "Other.", wrong], "a.docx", null, async () => ({}), "It left out 1 picture.");
  const fixes = review.issues.filter((i) => i.title === "Numbers do not match");
  assert.deepEqual(fixes.map((i) => [i.edit?.found, i.edit?.paragraph]), [[true, 0], [true, 2]]);
  assert.ok(review.issues.some((i) => i.title === "Part of this file was not read" && i.reason.includes("1 picture")));
});
