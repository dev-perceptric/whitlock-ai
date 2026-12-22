// Sharing a workflow as a file, finding matters from the search box, and the notification bell.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readWorkflowFile, workflowFile } from "../lib/workflow-file";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const lease = {
  name: "Lease check",
  description: "Reads a lease",
  practice_area: "Real estate" as const,
  inputs: [{ key: "lease", label: "Lease", type: "file" as const }],
  steps: [{ title: "Read", prompt: "Read {{lease}}" }],
};

test("a workflow survives a trip through a file", () => {
  const text = JSON.stringify(workflowFile(lease));
  assert.deepEqual(readWorkflowFile(text), lease);
  assert.ok(!text.includes("created_by"), "a file holds nothing about the firm or its people");
});

test("a file that is not a workflow gets a plain message", () => {
  const bad = { status: 400, message: /isn't a Whitlock workflow/ };
  assert.throws(() => readWorkflowFile("not json"), bad);
  assert.throws(() => readWorkflowFile("[]"), bad);
  assert.throws(() => readWorkflowFile(JSON.stringify({ name: "x", steps: lease.steps })), bad);
  assert.throws(() => readWorkflowFile(JSON.stringify({ ...workflowFile(lease), version: 99 })), { status: 400, message: /newer version/ });
  assert.throws(() => readWorkflowFile(JSON.stringify({ ...workflowFile(lease), steps: [] })), { status: 400 });
});

const [org, user, walled, matter] = Array.from({ length: 4 }, () => randomUUID());
let dbx: typeof import("../lib/db");
let search: typeof import("../lib/global-search");
let bell: typeof import("../lib/notifications");

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  [dbx, search, bell] = await Promise.all([import("../lib/db"), import("../lib/global-search"), import("../lib/notifications")]);
  await dbx.query("INSERT INTO organizations (id, name) VALUES ($1, 'Search firm')", [org]);
  await dbx.query("INSERT INTO users (id, email, name, password_hash) SELECT id, id::text || '@example.com', 'P', 'x' FROM unnest($1::uuid[]) id", [[user, walled]]);
  await dbx.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member'), ($1, $3, 'member')", [org, user, walled]);
  await dbx.withOrg(org, async (db) => {
    await db.query("INSERT INTO matters (id, org_id, name, number, client) VALUES ($1, $2, 'Harbor lease', '2041', 'Acme Foods')", [matter, org]);
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, reason) VALUES ($1, $2, $3, 'conflict')", [org, matter, walled]);
  });
});
after(async () => {
  if (url) await dbx.query("DELETE FROM organizations WHERE id = $1", [org]);
});

test("search finds a matter by its name, number or client", opts, async () => {
  for (const q of ["harbor", "2041", "acme"]) {
    const hits = await search.searchEverything(org, user, q);
    assert.deepEqual(hits.map((h) => [h.kind, h.title, h.href]), [["matter", "Harbor lease", `/matters/${matter}`]], q);
  }
});

test("search never shows a matter to someone walled off from it", opts, async () => {
  assert.deepEqual(await search.searchEverything(org, walled, "harbor"), []);
});

test("the bell hides a notice about a matter once its reader is walled off", opts, async () => {
  await dbx.withOrg(org, async (db) => {
    const notice = { kind: "docket", title: "New filing", body: "", link: `/matters/${matter}` };
    await bell.notify(db, org, [user, walled], notice, "");
    assert.equal((await bell.listNotifications(db, user)).length, 1);
    assert.equal(await bell.unreadCount(db, user), 1);
    assert.equal((await bell.listNotifications(db, walled)).length, 0);
    assert.equal(await bell.unreadCount(db, walled), 0);
  });
});
