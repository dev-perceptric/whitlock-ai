import assert from "node:assert/strict";
import { test } from "node:test";
import { matching, nextChoice } from "../lib/choices";

const people = [
  { value: "", label: "Everyone" },
  { value: "1", label: "Dana Cole", hint: "dana@firm.com" },
  { value: "2", label: "Sam Reyes", disabled: true },
  { value: "3", label: "Dean Park" },
];

test("matching finds every typed word in the label or the hint, in any case", () => {
  assert.deepEqual(matching(people, "cole DANA").map((p) => p.value), ["1"]);
  assert.deepEqual(matching(people, "firm.com").map((p) => p.value), ["1"]);
  assert.equal(matching(people, "  ").length, people.length);
  assert.equal(matching(people, "zzz").length, 0);
});

test("nextChoice skips choices that are off and stops at the ends", () => {
  assert.equal(nextChoice(people, 1, 1), 3);
  assert.equal(nextChoice(people, 3, 1), 3);
  assert.equal(nextChoice(people, 3, -1), 1);
  assert.equal(nextChoice(people, 0, -1), 0);
  assert.equal(nextChoice(people, -1, 1), 0);
  assert.equal(nextChoice([], -1, 1), -1);
});

test("matching puts labels that start with the typed text first", () => {
  const sides = ["employer", "supplier", "plaintiff"].map((v) => ({ value: v, label: v }));
  assert.deepEqual(matching(sides, "pl").map((s) => s.value), ["plaintiff", "employer", "supplier"]);
});
