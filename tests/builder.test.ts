// Agent Builder: names in prompts are checked, and demo mode picks the closest starter workflow.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkNames, inputName, promptNames, TEMPLATES } from "../lib/templates";
import { demoBuild } from "../lib/builder";

test("promptNames lists each {{name}} once", () => {
  assert.deepEqual(promptNames("Read {{lease}} and {{ client_name }}, then {{lease}} again. {not_this}"), ["lease", "client_name"]);
});

test("checkNames flags unknown names and {{previous}} in the first step", () => {
  const issues = checkNames(["lease", "client_name"], [
    { prompt: "Read {{lease}}. {{previous}}" },
    { prompt: "For {{client_name}} from {{previous}}, check {{missing_thing}}." },
  ]);
  assert.deepEqual(issues.map((i) => [i.step, i.name]), [
    [0, "previous"],
    [1, "missing_thing"],
  ]);
  assert.match(issues[1].message, /Step 2: \{\{missing_thing\}\} is not an input/);
});

test("with no inputs, {{input}} is the one allowed name", () => {
  assert.deepEqual(checkNames([], [{ prompt: "Summarize {{input}}" }]), []);
  assert.equal(checkNames([], [{ prompt: "Summarize {{lease}}" }]).length, 1);
});

test("every starter workflow passes the name check", () => {
  TEMPLATES.forEach((t) => assert.deepEqual(checkNames(t.inputs.map((i) => i.key), t.steps), [], t.name));
});

test("demo builder picks the closest starter workflow", () => {
  const lease = demoBuild("Check every lease for renewal dates and notice periods");
  assert.equal(lease.source, "starter");
  assert.match(lease.workflow.name + lease.workflow.description, /lease/i);
  const nda = demoBuild("Review an NDA and flag risky terms");
  assert.equal(nda.starter, "NDA review");
  const none = demoBuild("Zzz qqq");
  assert.equal(none.workflow.steps.length, 2);
  assert.deepEqual(none.issues, []);
});

test("opening a starter workflow to edit it flags nothing, because an input keeps the name its prompts use", () => {
  TEMPLATES.forEach((t) => assert.deepEqual(checkNames(t.inputs.map(inputName), t.steps), [], t.name));
  assert.equal(inputName({ key: "report", label: "Accident report" }), "report");
  assert.equal(inputName({ label: "Client notes!" }), "client_notes", "a new input is named after its label");
});
