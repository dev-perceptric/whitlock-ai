// Connected apps through Nango: sessions tagged with person and firm, saving only their own connections,
// signed webhooks, removal at Nango, proxy calls and app search. Nango is faked with a stub fetch.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
process.env.NANGO_SECRET_KEY = "nango-test-secret";
process.env.NANGO_WEBHOOK_KEY = "nango-signing-key";
process.env.NANGO_URL = "http://nango.test";

const orgA = randomUUID();
const orgB = randomUUID();
const lee = randomUUID();
const sam = randomUUID();
const OK = 200;
const CREATED = 201;
const MISSING = 404;
const FILE_SIZE = 10;
const HEX_SHA256 = 64;
const SAVED = 2;

type Call = { method: string; url: string; headers: Record<string, string>; body: string };
let calls: Call[] = [];
let remote: { connection_id: string; provider_config_key: string; tags: Record<string, string>; errors?: { type: string }[] }[] = [];

const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

/** A fake Nango: sessions, connection lists, deletes and a proxy that answers like Slack and Dropbox. */
async function fakeNango(input: string | URL | Request, init: RequestInit = {}): Promise<Response> {
  const u = new URL(String(input));
  const headers = Object.fromEntries(new Headers(init.headers).entries());
  calls.push({ method: init.method ?? "GET", url: u.pathname + u.search, headers, body: typeof init.body === "string" ? init.body : "" });
  if (headers.authorization !== "Bearer nango-test-secret") return reply(MISSING, {});
  if (u.pathname === "/connect/sessions") return reply(CREATED, { data: { token: "tok", expires_at: "2027-01-01T00:00:00Z", connect_link: "https://connect.example/tok" } });
  if (u.pathname === "/connections" && (init.method ?? "GET") === "GET") return reply(OK, { connections: remote });
  if (u.pathname.startsWith("/connections/") && init.method === "DELETE") return reply(OK, { success: true });
  if (u.pathname === "/proxy/api/search.messages")
    return reply(OK, { ok: true, messages: { matches: [{ text: "Closing moves to March 3.", permalink: "https://slack.example/p1", username: "client", ts: "1767225600.000100", channel: { name: "deal" } }] } });
  if (u.pathname === "/proxy/2/files/list_folder") return reply(OK, { entries: [{ ".tag": "file", id: "id:abc", name: "lease.pdf", size: FILE_SIZE }, { ".tag": "folder", id: "id:dir", name: "Deals" }] });
  return reply(MISSING, {});
}

type Lib = { db: typeof import("../lib/db"); nango: typeof import("../lib/nango"); files: typeof import("../lib/nango-files"); search: typeof import("../lib/nango-search") };
let lib: Lib;
const realFetch = globalThis.fetch;

/** The call fails with a message that holds this text. */
async function rejectsWith(p: Promise<unknown>, text: string): Promise<void> {
  await assert.rejects(p, (err: Error) => err.message.toLowerCase().includes(text.toLowerCase()));
}

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = { db: await import("../lib/db"), nango: await import("../lib/nango"), files: await import("../lib/nango-files"), search: await import("../lib/nango-search") };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Apps firm A'), ($2, 'Apps firm B')", [orgA, orgB]);
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1::uuid, $1::text || '@example.com', 'Lee', 'x'), ($2::uuid, $2::text || '@example.com', 'Sam', 'x')", [lee, sam]);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($3, $4, 'owner')", [orgA, lee, orgB, sam]);
  globalThis.fetch = fakeNango as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[lee, sam]]);
  await lib.db.getPool().end();
});

test("a sign-in session needs the app turned on, and is tagged with the person and the firm", opts, async () => {
  const user = { id: lee, email: "lee@example.com" };
  await rejectsWith(lib.nango.connectSession(orgA, user, "slack"), "has not turned on");
  await rejectsWith(lib.nango.connectSession(orgA, user, "not-an-app"), "not found");
  assert.deepEqual(await lib.nango.setAllowedApps(orgA, lee, ["slack", "dropbox", "bogus"]), ["dropbox", "slack"]);
  calls = [];
  const s = await lib.nango.connectSession(orgA, user, "slack");
  assert.equal(s.link, "https://connect.example/tok");
  const sent = JSON.parse(calls[0].body);
  assert.deepEqual(sent.tags, { organization_id: orgA, end_user_id: lee, end_user_email: "lee@example.com" });
  assert.deepEqual(sent.allowed_integrations, ["slack"]);
});

test("checking saves only this person's connections in this firm, and another firm cannot see them", opts, async () => {
  remote = [
    { connection_id: "c-slack", provider_config_key: "slack", tags: { organization_id: orgA, end_user_id: lee } },
    { connection_id: "c-dbx", provider_config_key: "dropbox", tags: { organization_id: orgA, end_user_id: lee } },
    { connection_id: "c-other", provider_config_key: "slack", tags: { organization_id: orgB, end_user_id: sam } },
    { connection_id: "c-box", provider_config_key: "box", tags: { organization_id: orgA, end_user_id: lee } },
  ];
  assert.equal(await lib.nango.checkConnections(orgA, lee), SAVED, "the other firm's and the not-allowed app are skipped");
  const mine = await lib.db.withOrg(orgA, (db) => lib.nango.listNango(db, lee));
  assert.deepEqual(mine.map((c) => c.nango_id).sort(), ["c-dbx", "c-slack"]);
  const seen = await lib.db.withOrg(orgB, (db) => db.query("SELECT nango_id FROM nango_connections"));
  assert.equal(seen.rows.length, 0);
  await rejectsWith(lib.db.withOrg(orgB, (db) => lib.nango.requireNango(db, sam, mine[0].id)), "not found");
});

test("a forged webhook is refused, a broken sign-in shows Reconnect and tells the person", opts, async () => {
  const body = JSON.stringify({ type: "auth", operation: "refresh", success: false, connectionId: "c-slack", providerConfigKey: "slack", tags: { organization_id: orgA, end_user_id: lee }, error: { type: "refresh_token_external_error", description: "Token revoked" } });
  assert.equal(lib.nango.validSignature(body, "0".repeat(HEX_SHA256)), false);
  assert.equal(lib.nango.validSignature(body, null), false);
  assert.equal(lib.nango.validSignature(body, lib.nango.signBody(body, "wrong-key")), false);
  assert.equal(lib.nango.validSignature(body, lib.nango.signBody(body, "nango-signing-key")), true);
  assert.equal(await lib.nango.handleWebhook(JSON.parse(body), ""), "broken");
  const row = await lib.db.withOrg(orgA, (db) => db.query<{ status: string }>("SELECT status FROM nango_connections WHERE nango_id = 'c-slack'"));
  assert.equal(row.rows[0].status, "error");
  const told = await lib.db.withOrg(orgA, (db) => db.query("SELECT 1 FROM notifications WHERE kind = 'app_broken' AND user_id = $1", [lee]));
  assert.equal(told.rows.length, 1);
  const recovered = { ...JSON.parse(body), success: true, error: undefined };
  assert.equal(await lib.nango.handleWebhook(recovered, ""), "refreshed");
  assert.equal(await lib.nango.handleWebhook({ ...recovered, tags: { organization_id: orgA, end_user_id: sam } }, ""), "ignored", "a person outside the firm is ignored");
});

test("the proxy sends the connection headers, and app search and file lists come back in Whitlock's shape", opts, async () => {
  const apps = await lib.search.searchAppsFor(orgA, lee);
  assert.deepEqual(apps.map((a) => a.app), ["slack"]);
  assert.equal(lib.search.mentionsApp("What did the client say in Slack about the closing date?", apps), true);
  calls = [];
  const hits = await lib.search.searchApp(apps[0], "closing date");
  assert.equal(hits[0].url, "https://slack.example/p1");
  assert.equal(hits[0].title, "client in #deal");
  assert.equal(calls[0].headers["connection-id"], "c-slack");
  assert.equal(calls[0].headers["provider-config-key"], "slack");
  const dbx = (await lib.db.withOrg(orgA, (db) => lib.nango.listNango(db, lee))).find((c) => c.app === "dropbox");
  assert.ok(dbx);
  const items = await lib.files.browseApp(orgA, lee, dbx.id, "", "");
  assert.deepEqual(items.map((i) => [i.name, i.folder, i.importable]), [["lease.pdf", false, true], ["Deals", true, false]]);
});

test("turning an app off, or file connectors off, stops browsing, importing and syncing at once", opts, async () => {
  const dbx = (await lib.db.withOrg(orgA, (db) => lib.nango.listNango(db, lee))).find((c) => c.app === "dropbox");
  assert.ok(dbx);
  const vault = await lib.db.withOrg(orgA, async (db) => (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility) VALUES ($1, 'Apps', $2, 'private') RETURNING id", [orgA, lee])).rows[0].id);
  const blocked = async (why: string) => {
    calls = [];
    await rejectsWith(lib.files.browseApp(orgA, lee, dbx.id, "", ""), why);
    await rejectsWith(lib.files.importFromApp(orgA, lee, vault, dbx.id, ["id:1"], null), why);
    await rejectsWith(lib.files.syncAppNow(orgA, lee, dbx.id), why);
    await lib.files.syncApps(orgA);
    assert.equal(calls.length, 0, "nothing was asked of the app");
  };
  await lib.nango.setAllowedApps(orgA, lee, ["slack"]);
  await blocked("has not turned on");
  await lib.nango.setAllowedApps(orgA, lee, ["slack", "dropbox"]);
  const orgs = await import("../lib/orgs");
  const on = await orgs.getFirmSettings(orgA);
  await orgs.setFirmSettings(orgA, lee, { ...on, connectors: false });
  await blocked("is turned off");
  await orgs.setFirmSettings(orgA, lee, on);
  assert.ok((await lib.files.browseApp(orgA, lee, dbx.id, "", "")).length > 0);
});

test("a made-up connection id is not found", opts, async () => {
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.nango.requireNango(db, lee, "made-up")), "not found");
});

test("removing a member deletes their connections at Nango too", opts, async () => {
  calls = [];
  assert.equal(await lib.nango.forgetNango(orgA, lee), SAVED);
  const deletes = calls.filter((c) => c.method === "DELETE").map((c) => c.url).sort();
  assert.deepEqual(deletes, ["/connections/c-dbx?provider_config_key=dropbox", "/connections/c-slack?provider_config_key=slack"]);
  const left = await lib.db.withOrg(orgA, (db) => db.query("SELECT 1 FROM nango_connections"));
  assert.equal(left.rows.length, 0);
});
