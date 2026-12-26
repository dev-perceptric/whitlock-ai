import assert from "node:assert/strict";
import { test } from "node:test";
import { checkWriting } from "../scripts/check-writing";

const whys = (text: string, title?: string) => checkWriting(text, title).filter((f) => f.level === "fix").map((f) => f.why);

test("lines that break a rule are found", () => {
  const cases: [string, RegExp][] = [
    ["Whitlock reads the lease — and every amendment.", /dash/],
    ["Try it today!", /exclamation/],
    ["It doesn’t read scans.", /contraction/],
    ["It is a seamless way to review contracts.", /seamless/],
    ["It is not just a summary, but a full record.", /contrast/],
    ["Use the final transcript, not a rough draft.", /contrast/],
    ["The result? A faster review.", /reveal/],
    ["To summarize, read the lease.", /summarize/i],
  ];
  cases.forEach(([line, why]) => assert.ok(whys(line).some((w) => why.test(w)), line));
});

test("ordinary legal writing passes", () => {
  [
    "To summarize a deposition, read the transcript once.",
    "He saw the water before the fall (38:7–15, 41:22–25).",
    "In federal court, a party has 30 days to respond under Fed. R. Civ. P. 34(b)(2)(A).",
    "The witness said, “I don’t know — ask the manager!”",
    "The tenant’s notice is due nine months before the term ends.",
    "Some NDAs include a promise not to hire staff, not to compete or not to contact customers.",
  ].forEach((line) => assert.deepEqual(whys(line), [], line));
});

test("headings, questions and counts are checked", () => {
  assert.deepEqual(whys("Text.\n\n## Overview\nText."), ["a heading that does not name its subject"]);
  assert.deepEqual(whys("Text.\n\n## What is an NDA?\nText.\n[faq]\nQ: What is an NDA?\nA: A contract.\n[/faq]"), ["a question that repeats a heading"]);
  const entry = (n: string) => `## ${n}\nReads leases.\n\n**Price:** $10.\n\n`;
  assert.deepEqual(whys(`Text.\n\n${entry("One")}${entry("Two")}`, "3 Best Tools for Leases"), ["the title says 3 and there are 2 entries"]);
  assert.deepEqual(whys(`Text.\n\n${entry("One")}${entry("Two")}`, "2 Best Tools for Leases"), []);
});
