// Citation marks and bracketed numbers that belong to the text.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { isCiteMark } from "../lib/cite-marks";

const KNOWN = new Set([1, 2, 5, 30]);
const marks = (text: string) => Array.from(text.matchAll(/\[(\d+)\]/g)).filter((m) => isCiteMark(text, m.index, Number(m[1]), KNOWN)).map((m) => Number(m[1]));

test("a source number after a claim is a citation", () => {
  assert.deepEqual(marks("Rent is due monthly [1]. Late rent bears interest [2][5], and the term is 3 years **[30]**."), [1, 2, 5, 30]);
  assert.deepEqual(marks("See [1] and [2]. According to [5], rent is due."), [1, 2, 5]);
  assert.deepEqual(marks("| Rent | $500 [1] |"), [1]);
  assert.deepEqual(marks("Unknown [9]."), [], "no such source");
});

test("a bracketed blank or amount is text, even when a source has that number", () => {
  const texts = ["within [30] days", "cap of $[5]", "USD [5]", "[5] Business Days", "a [30]-day period", "at least [2] directors", "[5]% of the price", "$[1],000", "fee of [2].5", "[1] million", "[1] to [2] months", "[2]-[5] years", "within **[30]** days", "thirty ([30]) days", "Section [5]", "UKSC 5 at [30]", "§ [2]"];
  for (const t of texts) assert.deepEqual(marks(t), [], t);
});
