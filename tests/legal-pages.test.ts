import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BACKUP_DAYS, DELETE_DAYS } from "../lib/company";
import { SUBPROCESSORS } from "../lib/trust";

// The terms and the privacy policy make promises. These tests keep the promises and the code in step.

const page = (name: string) => readFileSync(`app/${name}/page.tsx`, "utf8");
// Matches a section's address, as in `id: "refunds",`. Rejects `id="refunds"`.
// https://regex101.com/?regex=%5E%5Cs%2Bid%3A%20%22(%5Ba-z-%5D%2B)%22%2C%24&flags=gm&testString=%20%20id%3A%20%22refunds%22%2C
const ids = (name: string) => [...page(name).matchAll(/^\s+id: "([a-z-]+)",$/gm)].map((m) => m[1]);

test("every section has its own address, and the refund link works", () => {
  ["terms", "privacy"].forEach((n) => {
    assert.ok(ids(n).length > 10);
    assert.equal(new Set(ids(n)).size, ids(n).length);
  });
  assert.ok(ids("terms").includes("refunds"), "the contact page links to /terms#refunds");
});

test("deletion and backup times are the ones the code uses", () => {
  assert.ok(readFileSync("lib/data-controls.ts", "utf8").includes(`CLOSE_DAYS = ${DELETE_DAYS};`));
  assert.ok(readFileSync("lib/backups.ts", "utf8").includes(`KEEP_DAYS = ${BACKUP_DAYS};`));
});

test("every outside company that receives firm data is on the security page", () => {
  const listed = SUBPROCESSORS.map((s) => s.name).join(" ");
  ["Anthropic", "OVH", "Amazon Web Services", "Stripe", "Voyage", "Nango", "Google", "Microsoft", "Cloudflare"].forEach((n) => assert.ok(listed.includes(n), n));
});

test("people accept the terms wherever they create an account or enter a Space", () => {
  assert.equal(readFileSync("components/AuthForm.tsx", "utf8").split("<Agree ").length - 1, 3, "sign-up, and both ways to join a firm");
  assert.ok(readFileSync("app/invite/[token]/page.tsx", "utf8").includes("<Agree "));
});
