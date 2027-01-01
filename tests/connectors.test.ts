// Connectors: tokens are sealed, imports keep their source, sync brings in new versions,
// a failed refresh marks the connection, and nobody can use someone else's connection.
// A small fake Microsoft Graph runs in this process. Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import type { AddressInfo } from "node:net";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const NOT_FOUND = 404;
const BAD_GATEWAY = 502;
const OK = 200;
const UNAUTHORIZED = 401;
const FORBIDDEN = 403;
const UNAVAILABLE = 503;
const KEY_BYTES = 32;
const TOKEN_SECONDS = 3600;
const LEASE_BYTES = 30;
const PHOTO_BYTES = 9;
const SECOND_VERSION = 2;

process.env.CONNECTOR_KEY = randomBytes(KEY_BYTES).toString("hex");
process.env.STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "wl-conn-"));
process.env.MS_CLIENT_ID = "client";
process.env.MS_CLIENT_SECRET = "secret";

const org = randomUUID();
const otherOrg = randomUUID();
const owner = randomUUID();
const colleague = randomUUID();
const ids = { vault: "", conn: "", doc: "" };

// The fake Graph: one drive with one file whose text and cTag the tests change.
const file = { text: "Lease. Rent is $10,000 a month.", tag: "c1", refreshOk: true, serviceUp: true, tokenCalls: 0 };
const server = http.createServer((req, res) => {
  const send = (status: number, body: unknown, raw = false) => {
    res.writeHead(status, { "Content-Type": raw ? "application/octet-stream" : "application/json" });
    res.end(raw ? body : JSON.stringify(body));
  };
  const u = new URL(req.url ?? "/", "http://x");
  const routes: Record<string, () => void> = {
    "/common/oauth2/v2.0/token": () => {
      file.tokenCalls += 1;
      if (!file.serviceUp) return send(UNAVAILABLE, { error: "temporarily_unavailable" });
      const body = { access_token: `at-${file.tokenCalls}`, refresh_token: "rt", expires_in: TOKEN_SECONDS };
      return file.refreshOk ? send(OK, body) : send(UNAUTHORIZED, { error: "invalid_grant" });
    },
    "/me": () => send(OK, { mail: "lawyer@firm.test", displayName: "A Lawyer" }),
    "/me/drive/root/children": () =>
      send(OK, { value: [{ id: "f1", name: "lease.txt", size: LEASE_BYTES, file: {}, parentReference: { driveId: "d1" } }, { id: "z1", name: "photo.png", size: PHOTO_BYTES, file: {}, parentReference: { driveId: "d1" } }] }),
    "/drives/d1/items/f1": () => send(OK, { id: "f1", name: "lease.txt", cTag: file.tag, webUrl: "https://onedrive.test/lease.txt", file: {} }),
    "/drives/d1/items/f1/content": () => send(OK, Buffer.from(file.text), true),
  };
  const row = (id: string, drive = "d1") => ({ id, name: `${id}.txt`, size: 1, file: {}, parentReference: { driveId: drive } });
  Object.assign(routes, {
    "/me/drive/sharedWithMe": () =>
      u.searchParams.get("$skiptoken") ? send(OK, { value: [row("p2")] }) : send(OK, { value: [row("p1")], "@odata.nextLink": `http://${req.headers.host}/me/drive/sharedWithMe?$skiptoken=2` }),
    "/sites/many/drives": () => send(OK, { value: [{ id: "lib1", name: "Documents" }, { id: "lib2", name: "Contracts" }] }),
    "/sites/one/drives": () => send(OK, { value: [{ id: "lib2", name: "Contracts" }] }),
    "/drives/lib2/root/children": () => send(OK, { value: [row("deed", "lib2")] }),
  });
  const handler = routes[u.pathname];
  return handler ? handler() : send(NOT_FOUND, { error: "not found" });
});

type Lib = { db: typeof import("../lib/db"); conn: typeof import("../lib/connectors"); box: typeof import("../lib/secretbox") };
let lib: Lib;

before(async () => {
  if (!url) return;
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.MS_LOGIN_URL = base;
  process.env.MS_GRAPH_URL = base;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = { db: await import("../lib/db"), conn: await import("../lib/connectors"), box: await import("../lib/secretbox") };
  const { query, withOrg } = lib.db;
  await query("INSERT INTO organizations (id, name) VALUES ($1, 'Conn firm'), ($2, 'Other firm')", [org, otherOrg]);
  await Promise.all([owner, colleague].map((id) => query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'T', 'x')", [id, `${id}@example.com`])));
  await Promise.all([owner, colleague].map((id) => query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [org, id])));
  ids.vault = await withOrg(org, async (db) => {
    const v = await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility) VALUES ($1, 'Deal', $2, 'private') RETURNING id", [org, owner]);
    return v.rows[0].id;
  });
});

after(async () => {
  server.close();
  if (!url) return;
  const { query, getPool } = lib.db;
  await query("DELETE FROM organizations WHERE id = ANY($1)", [[org, otherOrg]]);
  await query("DELETE FROM users WHERE id = ANY($1)", [[owner, colleague]]);
  await getPool().end();
});

test("sealed tokens open with the key and fail if changed", opts, () => {
  const sealed = lib.box.seal({ access_token: "abc" });
  assert.ok(!sealed.includes("abc"));
  assert.deepEqual(lib.box.open(sealed), { access_token: "abc" });
  const parts = sealed.split(".");
  const flipped = [...parts.slice(0, -1), `${parts[3].startsWith("A") ? "B" : "A"}${parts[3].slice(1)}`].join(".");
  assert.throws(() => lib.box.open(flipped));
});

test("sign-in saves one sealed connection per person and provider", opts, async () => {
  const start = lib.conn.startAuth("microsoft");
  assert.ok(start.url.includes("code_challenge_method=S256"));
  ids.conn = await lib.conn.finishAuth(org, owner, "microsoft", "code", start.verifier);
  const again = await lib.conn.finishAuth(org, owner, "microsoft", "code", start.verifier);
  assert.equal(again, ids.conn);
  const row = await lib.db.withOrg(org, async (db) => (await db.query<{ tokens: string; account_email: string }>("SELECT tokens, account_email FROM connections WHERE id = $1", [ids.conn])).rows[0]);
  assert.equal(row.account_email, "lawyer@firm.test");
  assert.ok(!row.tokens.includes("at-"));
});

test("connections are hidden from other firms and other people", opts, async () => {
  const seen = await lib.db.withOrg(otherOrg, async (db) => (await db.query("SELECT id FROM connections WHERE id = $1", [ids.conn])).rows.length);
  assert.equal(seen, 0);
  await assert.rejects(lib.conn.browse(org, colleague, ids.conn, "", ""), (e: { status?: number }) => e.status === NOT_FOUND);
});

test("browse marks files that cannot be imported", opts, async () => {
  const items = await lib.conn.browse(org, owner, ids.conn, "", "");
  const lease = items.find((i) => i.name === "lease.txt");
  assert.equal(lease?.id, "d1/f1");
  assert.equal(lease?.importable, true);
  assert.equal(items.find((i) => i.name === "photo.png")?.importable, false);
});

test("import keeps the source, and a second import of the same file is skipped", opts, async () => {
  const [r] = await lib.conn.importFiles(org, owner, ids.vault, ids.conn, ["d1/f1"], null);
  assert.equal(r.ok, true, r.error);
  ids.doc = r.documentId ?? "";
  const doc = await lib.db.withOrg(org, async (db) => (await db.query<{ source_provider: string; source_version: string; source_url: string }>("SELECT source_provider, source_version, source_url FROM documents WHERE id = $1", [ids.doc])).rows[0]);
  assert.deepEqual(doc, { source_provider: "microsoft", source_version: "c1", source_url: "https://onedrive.test/lease.txt" });
  const [dup] = await lib.conn.importFiles(org, owner, ids.vault, ids.conn, ["d1/f1"], null);
  assert.equal(dup.ok, false);
});

test("a colleague without edit rights cannot import into the Vault", opts, async () => {
  await assert.rejects(lib.conn.importFiles(org, colleague, ids.vault, ids.conn, ["d1/f1"], null), (e: { status?: number }) => e.status === NOT_FOUND);
});

test("sync adds a new version only when the file changed", opts, async () => {
  assert.equal(await lib.conn.syncOrg(org), 0);
  file.text = "Lease. Rent is $12,500 a month.";
  file.tag = "c2";
  assert.equal(await lib.conn.syncOrg(org), 1);
  const doc = await lib.db.withOrg(org, async (db) => (await db.query<{ version: number; source_version: string }>("SELECT version, source_version FROM documents WHERE id = $1", [ids.doc])).rows[0]);
  assert.deepEqual(doc, { version: SECOND_VERSION, source_version: "c2" });
  const text = await lib.db.withOrg(org, async (db) => (await db.query<{ text: string }>("SELECT text FROM document_pages WHERE document_id = $1", [ids.doc])).rows[0].text);
  assert.ok(text.includes("12,500"));
});

test("a failed refresh marks the connection so the user can reconnect", opts, async () => {
  await lib.db.withOrg(org, (db) => db.query("UPDATE connections SET tokens = $2 WHERE id = $1", [ids.conn, lib.box.seal({ access_token: "old", refresh_token: "rt", expires_at: 0 })]));
  file.refreshOk = false;
  await assert.rejects(lib.conn.browse(org, owner, ids.conn, "", ""), (e: { status?: number }) => e.status === BAD_GATEWAY);
  const status = await lib.db.withOrg(org, async (db) => (await db.query<{ status: string }>("SELECT status FROM connections WHERE id = $1", [ids.conn])).rows[0].status);
  assert.equal(status, "error");
  file.refreshOk = true;
});

test("disconnect deletes the tokens and keeps the imported file", opts, async () => {
  await assert.rejects(lib.conn.disconnect(org, colleague, ids.conn), (e: { status?: number }) => e.status === NOT_FOUND);
  await lib.conn.disconnect(org, owner, ids.conn);
  const left = await lib.db.withOrg(org, async (db) => ({
    conns: (await db.query("SELECT 1 FROM connections WHERE id = $1", [ids.conn])).rows.length,
    doc: (await db.query<{ source_connection_id: string | null }>("SELECT source_connection_id FROM documents WHERE id = $1", [ids.doc])).rows[0],
  }));
  assert.equal(left.conns, 0);
  assert.equal(left.doc.source_connection_id, null);
});

const connRow = async () =>
  lib.db.withOrg(org, async (db) => (await db.query<{ status: string; last_error: string | null }>("SELECT status, last_error FROM connections WHERE id = $1", [ids.conn])).rows[0]);
const alerts = async () => lib.db.withOrg(org, async (db) => (await db.query("SELECT 1 FROM notifications WHERE user_id = $1 AND kind = 'app_broken'", [owner])).rows.length);
const useOldToken = (sealed = lib.box.seal({ access_token: "old", refresh_token: "rt", expires_at: 0 })) =>
  lib.db.withOrg(org, (db) => db.query("UPDATE connections SET tokens = $2, status = 'active', last_error = NULL WHERE id = $1", [ids.conn, sealed]));
const sourceConn = async () => lib.db.withOrg(org, async (db) => (await db.query<{ c: string | null }>("SELECT source_connection_id AS c FROM documents WHERE id = $1", [ids.doc])).rows[0].c);

test("connecting the same account again picks up syncing for files imported before", opts, async () => {
  ids.conn = await lib.conn.finishAuth(org, owner, "microsoft", "code", "v");
  assert.equal(await sourceConn(), ids.conn);
  // A file from before accounts were kept: importing it again links it.
  await lib.db.withOrg(org, (db) => db.query("UPDATE documents SET source_connection_id = NULL, source_account = NULL WHERE id = $1", [ids.doc]));
  const [r] = await lib.conn.importFiles(org, owner, ids.vault, ids.conn, ["d1/f1"], null);
  assert.deepEqual([r.ok, r.documentId], [true, ids.doc]);
  assert.equal(await sourceConn(), ids.conn);
});

test("a sign-in service that is down does not end the connection", opts, async () => {
  const before = await alerts();
  await useOldToken();
  file.serviceUp = false;
  await assert.rejects(lib.conn.browse(org, owner, ids.conn, "", ""), (e: Error) => e.message.includes("try again in a few minutes"));
  assert.equal(await lib.conn.syncOrg(org), 0);
  const row = await connRow();
  assert.equal(row.status, "active");
  assert.ok(row.last_error?.includes("didn't answer"), "Settings says why the last check failed");
  file.serviceUp = true;
  assert.ok((await lib.conn.browse(org, owner, ids.conn, "", "")).length > 0, "it works again by itself");
  assert.equal(await alerts(), before);
});

test("a refused sign-in, or a changed key, asks the owner to connect again, once", opts, async () => {
  const before = await alerts();
  await useOldToken();
  file.refreshOk = false;
  await assert.rejects(lib.conn.browse(org, owner, ids.conn, "", ""));
  await assert.rejects(lib.conn.browse(org, owner, ids.conn, "", ""));
  file.refreshOk = true;
  assert.equal((await connRow()).status, "error");
  assert.equal(await alerts(), before + 1);
  await useOldToken("v1.sealed.with.anotherkey");
  await assert.rejects(lib.conn.browse(org, owner, ids.conn, "", ""), (e: Error) => e.message.includes("Connect it again"));
  assert.equal((await connRow()).status, "error");
  assert.equal(await alerts(), before + 1 + 1);
  await useOldToken();
});

test("browsing reads every page and every library of a site", opts, async () => {
  const names = async (folder: string) => (await lib.conn.browse(org, owner, ids.conn, folder, "")).map((i) => i.name);
  assert.deepEqual(await names("shared"), ["p1.txt", "p2.txt"]);
  assert.deepEqual(await names("site:many"), ["Documents", "Contracts"]);
  assert.deepEqual(await names("drive:lib2"), ["deed.txt"]);
  assert.deepEqual(await names("site:one"), ["deed.txt"], "a single library opens straight away");
});

test("a list is marked as cut when the service keeps sending the same page", async () => {
  const { allPages } = await import("../lib/connector-http");
  const same = { id: "a", name: "a", folder: false, size: 0, modified: "", importable: true };
  const list = await allPages<number>(async () => ({ items: [same], next: 1 }));
  assert.deepEqual([list.length, list.more], [1, true]);
});

test("with file connectors off, browsing, importing and signing in all stop", opts, async () => {
  const orgs = await import("../lib/orgs");
  const on = await orgs.getFirmSettings(org);
  await orgs.setFirmSettings(org, owner, { ...on, connectors: false });
  const off = (e: { status?: number }) => e.status === FORBIDDEN;
  await assert.rejects(lib.conn.browse(org, owner, ids.conn, "", ""), off);
  await assert.rejects(lib.conn.importFiles(org, owner, ids.vault, ids.conn, ["d1/f1"], null), off);
  await assert.rejects(lib.conn.finishAuth(org, owner, "microsoft", "code", "v"), off);
  await orgs.assertSwitchOn(org, new Request(`http://x/api/connections/${ids.conn}`, { method: "DELETE" }));
  await orgs.setFirmSettings(org, owner, on);
});
