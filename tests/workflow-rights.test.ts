// Who may change or delete a shared workflow: its author, or a firm admin.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const [org, otherOrg, admin, author, colleague, flow] = Array.from({ length: 6 }, () => randomUUID());
let lib: { db: typeof import("../lib/db"); wf: typeof import("../lib/workflows") };

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  const [db, wf] = await Promise.all([import("../lib/db"), import("../lib/workflows")]);
  lib = { db, wf };
  await db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Flow firm'), ($2, 'Other firm')", [org, otherOrg]);
  await db.query("INSERT INTO users (id, email, name, password_hash) SELECT id, id::text || '@example.com', 'P', 'x' FROM unnest($1::uuid[]) id", [[admin, author, colleague]]);
  await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'admin'), ($1, $3, 'member'), ($1, $4, 'member')", [org, admin, author, colleague]);
  await db.withOrg(org, (c) => c.query("INSERT INTO workflows (id, org_id, name, description, steps, practice_area, inputs, created_by) VALUES ($1, $2, 'Lease check', '', '[]', 'General', '[]', $3)", [flow, org, author]));
});
after(async () => {
  if (url) await lib.db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[org, otherOrg]]);
});

const check = (firm: string, id: string, role: "admin" | "member") => lib.db.withOrg(firm, (c) => lib.wf.requireWorkflowEditor(c, id, role, flow));

test("the author and firm admins may change a workflow", opts, async () => {
  await check(org, author, "member");
  await check(org, admin, "admin");
});

test("a colleague may use it, and is told who can change it", opts, async () => {
  await assert.rejects(check(org, colleague, "member"), { status: 403, message: /person who made this workflow/ });
});

test("another firm's admin does not learn that it exists", opts, async () => {
  await assert.rejects(check(otherOrg, admin, "admin"), { status: 404 });
});
