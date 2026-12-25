import assert from "node:assert/strict";
import { test } from "node:test";
import { BILLING_FACTS, DIFFERENCES, INCLUDED, PLAN_VIEWS } from "../lib/plan-details";
import { PLAN_ORDER, PLANS, tokenCount } from "../lib/plans";

const rows = [...DIFFERENCES, ...INCLUDED].flatMap((g) => g.rows);

test("the comparison says what each plan really allows", () => {
  const row = (label: string) => rows.find((r) => r.label === label)?.values;
  for (const id of PLAN_ORDER) {
    const has = PLANS[id].features;
    assert.equal(row("AI usage")?.[id], tokenCount(PLANS[id].tokensPerSeat));
    assert.equal(row("File storage")?.[id], `${PLANS[id].storageGb.toLocaleString("en-US")} GB`);
    assert.equal(row("Google and Microsoft sign-in")?.[id], true, "the app offers it to every firm");
    assert.equal(row("SAML single sign-on")?.[id], has.includes("saml"));
    assert.equal(row("Required single sign-on")?.[id], has.includes("require_sso"));
    assert.equal(row("SCIM user sync")?.[id], has.includes("scim"));
    assert.equal(row("Audit log export")?.[id], has.includes("audit_export"));
  }
});

test("the cards have the same rows, so they line up", () => {
  const labels = PLAN_VIEWS.map((p) => p.specs.map((s) => s.label).join());
  assert.equal(new Set(labels).size, 1);
  assert.equal(new Set(INCLUDED.map((g) => g.rows.length)).size, 1);
  assert.equal(new Set(rows.map((r) => r.label)).size, rows.length, "no feature is listed twice");
});

test("token counts read as words", () => {
  assert.equal(tokenCount(500_000), "500,000");
  assert.equal(tokenCount(2_500_000), "2.5 million");
  assert.equal(tokenCount(2_000_000_000), "2,000 million");
});

test("the plans keep a professional tone, and the medical caution stays", () => {
  const texts = [...rows.flatMap((r) => [r.label, r.note]), ...BILLING_FACTS.flatMap((f) => [f.title, f.text]), ...PLAN_VIEWS.flatMap((p) => p.specs.flatMap((s) => [s.value, s.note]))];
  assert.deepEqual(texts.filter((t) => /\b\w+(?:n’t|’(?:ll|re|ve|d|m))\b|\b(?:it|that|there|what|here|who|let)’s\b|made[- ]up|!/i.test(t)), []);
  assert.match(INCLUDED.find((g) => g.name === "Injury cases")?.care ?? "", /not yet in place/);
});
