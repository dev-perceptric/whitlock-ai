// Checks the starter workflows. No database needed.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_INPUTS, fillPrompt, inputKey, isInputKey, PRACTICE_AREAS, TEMPLATES } from "../lib/templates";

const STARTER_COUNT = 23;
const PREVIOUS = "previous";

/** The {{names}} a prompt uses. */
function namesIn(prompt: string): string[] {
  // Accepts: a name in double braces, as in "{{client_notes}}".
  // Rejects: single braces or spaces, as in "{client notes}".
  // https://regex101.com/?regex=%5C%7B%5C%7B(%5Ba-z0-9_%5D%2B)%5C%7D%5C%7D&flags=g&testString=Find%20%7B%7Bclient_notes%7D%7D%20in%20%7Bclient%20notes%7D
  return Array.from(prompt.matchAll(/\{\{([a-z0-9_]+)\}\}/g), (m) => m[1]);
}

test("there are 23 starter workflows with unique names", () => {
  assert.equal(TEMPLATES.length, STARTER_COUNT);
  assert.equal(new Set(TEMPLATES.map((t) => t.name)).size, STARTER_COUNT);
});

test("every practice area except General has starter workflows", () => {
  const used = new Set(TEMPLATES.map((t) => t.practiceArea));
  assert.ok(PRACTICE_AREAS.filter((a) => a !== "General").every((a) => used.has(a)));
});

test("each prompt only uses its workflow's inputs and {{previous}}", () => {
  const problems = TEMPLATES.flatMap((t) => {
    const keys = new Set([...(t.inputs.length ? t.inputs : DEFAULT_INPUTS).map((x) => x.key), PREVIOUS]);
    return t.steps.flatMap((s, i) =>
      namesIn(s.prompt)
        .filter((n) => !keys.has(n) || (i === 0 && n === PREVIOUS))
        .map((n) => `${t.name} step ${i + 1}: {{${n}}}`),
    );
  });
  assert.deepEqual(problems, []);
});

test("each input is used by at least one step", () => {
  const unused = TEMPLATES.flatMap((t) =>
    t.inputs.filter((x) => !t.steps.some((s) => namesIn(s.prompt).includes(x.key))).map((x) => `${t.name}: ${x.key}`),
  );
  assert.deepEqual(unused, []);
});

test("fillPrompt fills every name and leaves no braces", () => {
  const t = TEMPLATES.find((x) => x.name === "Due diligence issues list");
  assert.ok(t);
  const values = Object.fromEntries(t.inputs.map((x) => [x.key, `<${x.key}>`]));
  const out = t.steps.map((s) => fillPrompt(s.prompt, values, "<prev>"));
  assert.ok(out.every((o) => !o.includes("{{")));
  assert.ok(out[1].includes("<prev>"));
});

test("fillPrompt fills a name written with spaces inside the braces", () => {
  assert.equal(fillPrompt("Read {{ input }} and {{previous }}.", { input: "the lease" }, "the summary"), "Read the lease and the summary.");
});

test("fillPrompt puts a file's text in exactly as it is", () => {
  const text = "Revenue (in US$'000) was $$5. See $& and $1. Write {{previous}} or {{notes}} here.";
  assert.equal(fillPrompt("File: {{input}} Notes: {{notes}} End", { input: text, notes: "none" }, "earlier"), `File: ${text} Notes: none End`);
});

test("an input keeps its name when it is saved again", () => {
  const key = inputKey("Client name of the lead party a b");
  assert.equal(inputKey(key), key);
  assert.ok(isInputKey("client_name_of_the_lead_party_"), "a name saved before is kept");
});
