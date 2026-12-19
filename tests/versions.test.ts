// Checks the version compare. No database needed.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { compareText } from "../lib/compare";

test("compare changes whole words", () => {
  const parts = compareText("pay rent of $18,500, due monthly.", "pay rent of $21,000, due monthly.");
  assert.deepEqual(
    parts.filter((p) => p.kind !== "same").map((p) => [p.kind, p.text]),
    [
      ["removed", "$18,500,"],
      ["added", "$21,000,"],
    ],
  );
});

test("compare keeps the text the same when nothing changed", () => {
  const text = "Line one.\n\nLine two.";
  const parts = compareText(text, text);
  assert.equal(parts.map((p) => p.text).join(""), text);
  assert.ok(parts.every((p) => p.kind === "same"));
});

test("compare rebuilds both versions from its parts", () => {
  const a = "1. Term. Five years.\n2. Rent. $10.";
  const b = "1. Term. Seven years.\n2. Rent. $10.\n3. Parking. Four spaces.";
  const parts = compareText(a, b);
  assert.equal(parts.filter((p) => p.kind !== "added").map((p) => p.text).join(""), a);
  assert.equal(parts.filter((p) => p.kind !== "removed").map((p) => p.text).join(""), b);
});
