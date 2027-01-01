// iManage and NetDocuments: sign-in, browse, matter workspace links, sync of new files and
// versions, ethical walls, and saving drafts and Word redlines back as new versions.
// Fake iManage and NetDocuments servers answer through a fake fetch.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const KEY_BYTES = 32;
const TOKEN_SECONDS = 3600;
const OK = 200;
const NOT_FOUND = 404;
const UNAVAILABLE = 503;
const FIRST = 1;
const SECOND = 2;
const THIRD = 3;
const FOURTH = 4;
const LEASE_NO = 1001;
const NOTE_NO = 1002;
const NEW_NO = 1003;
const CUSTOMER = 77;
const LATE_NO = 1050;
const PAGED_FROM = 2000;
const PAGE = 200;
const BIG = 700;

process.env.CONNECTOR_KEY = randomBytes(KEY_BYTES).toString("hex");
process.env.STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "wl-dms-"));
process.env.IMANAGE_CLIENT_ID = "im-client";
process.env.IMANAGE_CLIENT_SECRET = "im-secret";
process.env.IMANAGE_URL = "https://im.test";
process.env.NETDOCS_CLIENT_ID = "nd-client";
process.env.NETDOCS_CLIENT_SECRET = "nd-secret";
process.env.NETDOCS_AUTH_URL = "https://nd-auth.test/neWeb2/OAuth.aspx";
process.env.NETDOCS_API_URL = "https://nd.test";

const orgA = randomUUID();
const lee = randomUUID();
const sam = randomUUID();
const walled = randomUUID();
const outsider = randomUUID();
const ids = { matter: "", vault: "", otherVault: "", imConn: "", ndConn: "", link: "", lease: "", note: "", draft: "", ndDoc: "" };

// ---------------------------------------------------------------------------
// Fake iManage: one workspace (matter 1001-0001) with a Documents folder holding two files.
// ---------------------------------------------------------------------------

type ImVersion = { id: string; document_number: number; version: number; name: string; extension: string; text: string; comment?: string };
const LIB = "/work/api/v2/customers/77/libraries/ACTIVE";
const im = {
  docs: new Map<number, ImVersion[]>([
    [LEASE_NO, [{ id: "ACTIVE!1001.1", document_number: LEASE_NO, version: 1, name: "Lease", extension: "txt", text: "Lease. Rent is $10,000 a month." }]],
    [NOTE_NO, [{ id: "ACTIVE!1002.1", document_number: NOTE_NO, version: 1, name: "Note", extension: "txt", text: "File note. Call the landlord." }]],
  ]),
  folderDocs: new Set([LEASE_NO, NOTE_NO]),
  next: NEW_NO,
  /** Set to make iManage refuse saves. */
  down: false,
  saves: [] as { path: string; profile: string; filename: string; size: number }[],
};
const latestIm = (n: number) => (im.docs.get(n) ?? []).slice(-1)[0];
const numOf = (id: string) => Number(id.slice(id.indexOf("!") + 1, id.indexOf(".")));

// ---------------------------------------------------------------------------
// Fake NetDocuments: one cabinet with one workspace holding one file.
// ---------------------------------------------------------------------------

const nd = { version: 1, text: "NDA. Two year term.", tokenAuth: "", saves: [] as string[] };

const json = (body: unknown, status = OK) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const u = new URL(String(input));
  const p = decodeURIComponent(u.pathname);
  const method = init?.method ?? "GET";
  if (u.host === "im.test") {
    if (p === "/auth/oauth2/token") return json({ access_token: "im-at", refresh_token: "im-rt", expires_in: TOKEN_SECONDS });
    if (p === "/api") return json({ data: { user: { id: "LEE", email: "lee@firm.test", full_name: "Lee", customer_id: CUSTOMER }, work: { libraries: [{ alias: "ACTIVE" }], preferred_library: "ACTIVE" } } });
    if (p === `${LIB}/workspaces`) return json({ data: [{ id: "ACTIVE!55", name: "Acme v. Harbor", custom1: "1001", custom2: "0001" }] });
    if (p === `${LIB}/workspaces/ACTIVE!55/children`) return json({ data: [{ id: "ACTIVE!56", name: "Documents" }, { id: "ACTIVE!57", name: "Correspondence" }] });
    if (p === `${LIB}/folders/ACTIVE!56/children` || p === `${LIB}/folders/ACTIVE!57/children`) return json({ data: [] });
    if (p === `${LIB}/folders/ACTIVE!57/documents` && method === "GET") return json({ data: [] });
    if (p === `${LIB}/folders/ACTIVE!56/documents` && method === "GET") {
      const from = Number(u.searchParams.get("offset"));
      return json({ data: [...im.folderDocs].slice(from, from + Number(u.searchParams.get("limit"))).map((n) => latestIm(n)) });
    }
    if (p === `${LIB}/folders/ACTIVE!56/documents` && method === "POST") {
      const form = init?.body as FormData;
      const file = form.get("file") as File;
      const n = im.next++;
      const prof = JSON.parse(String(form.get("profile"))) as { doc_profile: { name: string; extension: string } };
      const v: ImVersion = { id: `ACTIVE!${n}.1`, document_number: n, version: 1, name: prof.doc_profile.name, extension: prof.doc_profile.extension, text: await file.text() };
      im.docs.set(n, [v]);
      im.folderDocs.add(n);
      im.saves.push({ path: p, profile: String(form.get("profile")), filename: file.name, size: file.size });
      return json({ data: v });
    }
    // A versions path. Matches ".../documents/ACTIVE!1001.2/versions"; rejects ".../documents/ACTIVE!1001.2/download".
    // https://regex101.com/?regex=%5E.*%5C%2Fdocuments%5C%2F(ACTIVE!%5Cd%2B%5C.%5Cd%2B)%5C%2Fversions%24&testString=%2Fdocuments%2FACTIVE!1001.2%2Fversions
    const versions = p.match(/^.*\/documents\/(ACTIVE!\d+\.\d+)\/versions$/);
    if (versions && method === "GET") return json({ data: im.docs.get(numOf(versions[1])) ?? [] });
    if (versions && method === "POST" && im.down) return json({ error: "down" }, UNAVAILABLE);
    if (versions && method === "POST") {
      const form = init?.body as FormData;
      const file = form.get("file") as File;
      const n = numOf(versions[1]);
      const last = latestIm(n);
      const v: ImVersion = { ...last, id: `ACTIVE!${n}.${last.version + 1}`, version: last.version + 1, text: await file.text() };
      im.docs.set(n, [...(im.docs.get(n) ?? []), v]);
      im.saves.push({ path: p, profile: String(form.get("profile")), filename: file.name, size: file.size });
      return json({ data: v });
    }
    // A download path. Matches ".../documents/ACTIVE!1001.2/download"; rejects ".../documents/ACTIVE!1001.2/versions".
    // https://regex101.com/?regex=%5E.*%5C%2Fdocuments%5C%2F(ACTIVE!(%5Cd%2B)%5C.(%5Cd%2B))%5C%2Fdownload%24&testString=%2Fdocuments%2FACTIVE!1001.2%2Fdownload
    const download = p.match(/^.*\/documents\/(ACTIVE!(\d+)\.(\d+))\/download$/);
    if (download) {
      const v = (im.docs.get(Number(download[2])) ?? []).find((x) => x.id === download[1]);
      return v ? new Response(Buffer.from(v.text)) : json({ error: "gone" }, NOT_FOUND);
    }
  }
  if (u.host === "nd.test") {
    if (p === "/v1/OAuth") {
      nd.tokenAuth = String((init?.headers as Record<string, string>)?.Authorization ?? "");
      return json({ access_token: "nd-at", refresh_token: "nd-rt", expires_in: TOKEN_SECONDS });
    }
    if (p === "/v1/User/info") return json({ email: "lee@firm.test", displayName: "Lee" });
    if (p === "/v1/User/cabinets") return json([{ id: "NG-CAB1", name: "Litigation" }]);
    if (p === "/v1/Search/NG-CAB1") return json({ standardList: [{ id: "4800-0000-0001", name: "Acme v. Harbor", extension: "ndws" }] });
    if (p === "/v1/Folder/4800-0000-0001/content") return json({ standardList: [{ id: "4824-1234-5678", name: "NDA", extension: "txt", size: nd.text.length, version: nd.version }] });
    if (p === "/v1/Document/4824-1234-5678/info") return json({ standardAttributes: { id: "4824-1234-5678", name: "NDA", extension: "txt", version: nd.version, url: "https://nd.test/d/4824" } });
    if (p === "/v1/Document/4824-1234-5678") return new Response(Buffer.from(nd.text));
    if (p === "/v1/Document/4824-1234-5678/new-version" && method === "POST") {
      const file = (init?.body as FormData).get("file") as File;
      nd.text = await file.text();
      nd.version += 1;
      nd.saves.push(file.name);
      return json({ ok: true });
    }
  }
  return json({ error: `no fake for ${method} ${u.host}${p}` }, NOT_FOUND);
}

type Lib = {
  db: typeof import("../lib/db");
  conn: typeof import("../lib/connectors");
  dms: typeof import("../lib/dms");
  access: typeof import("../lib/access");
  versions: typeof import("../lib/versions");
};
let lib: Lib;
const realFetch = globalThis.fetch;

async function docRow(id: string) {
  const r = await lib.db.withOrg(orgA, (db) =>
    db.query<{ version: number; source_label: string | null; source_id: string | null; source_version: string | null; source_provider: string | null }>(
      "SELECT version, source_label, source_id, source_version, source_provider FROM documents WHERE id = $1",
      [id],
    ),
  );
  return r.rows[0];
}

async function docByName(name: string): Promise<string> {
  const r = await lib.db.withOrg(orgA, (db) => db.query<{ id: string }>("SELECT id FROM documents WHERE filename = $1", [name]));
  return r.rows[0]?.id ?? "";
}

before(async () => {
  if (!url) return;
  globalThis.fetch = fakeFetch as typeof fetch;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    conn: await import("../lib/connectors"),
    dms: await import("../lib/dms"),
    access: await import("../lib/access"),
    versions: await import("../lib/versions"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'DMS firm')", [orgA]);
  await lib.db.query(
    `INSERT INTO users (id, email, name, password_hash) VALUES ($1::uuid, $1::text || '@example.com', 'Lee', 'x'), ($2::uuid, $2::text || '@example.com', 'Sam', 'x'),
       ($3::uuid, $3::text || '@example.com', 'Wall', 'x'), ($4::uuid, $4::text || '@example.com', 'Out', 'x')`,
    [lee, sam, walled, outsider],
  );
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member'), ($1, $4, 'member'), ($1, $5, 'member')", [orgA, lee, sam, walled, outsider]);
  await lib.db.withOrg(orgA, async (db) => {
    ids.matter = (await db.query<{ id: string }>("INSERT INTO matters (org_id, number, name, client, created_by) VALUES ($1, '1001-0001', 'Acme v. Harbor', 'Acme', $2) RETURNING id", [orgA, lee]))
      .rows[0].id;
    ids.vault = (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'Acme files', $2, 'firm', $3) RETURNING id", [orgA, lee, ids.matter])).rows[0]
      .id;
    ids.otherVault = (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility) VALUES ($1, 'Other', $2, 'private') RETURNING id", [orgA, lee])).rows[0].id;
    await db.query("INSERT INTO matter_members (org_id, matter_id, user_id, role) VALUES ($1, $2, $3, 'lead'), ($1, $2, $4, 'member')", [orgA, ids.matter, lee, sam]);
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [orgA, ids.matter, walled, lee]);
  });
});

after(async () => {
  globalThis.fetch = realFetch;
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = $1", [orgA]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[lee, sam, walled, outsider]]);
  await lib.db.getPool().end();
});

test("iManage sign-in saves the customer and library with the connection", opts, async () => {
  const start = lib.conn.startAuth("imanage");
  assert.ok(start.url.startsWith("https://im.test/auth/oauth2/authorize?"), start.url);
  ids.imConn = await lib.conn.finishAuth(orgA, lee, "imanage", "code", start.verifier);
  const [c] = await lib.db.withOrg(orgA, (db) => lib.conn.listConnections(db, lee));
  assert.equal(c.provider, "imanage");
  assert.deepEqual({ customer: c.config.customerId, library: c.config.library }, { customer: "77", library: "ACTIVE" });
});

test("browse lists workspaces by matter number, then folders, then files", opts, async () => {
  const ws = await lib.conn.browse(orgA, lee, ids.imConn, "", "1001");
  assert.equal(ws[0].id, "ws:ACTIVE!55");
  assert.ok(ws[0].name.includes("1001-0001"), ws[0].name);
  const folders = await lib.conn.browse(orgA, lee, ids.imConn, "ws:ACTIVE!55", "");
  assert.deepEqual(
    folders.map((f) => f.name),
    ["Documents", "Correspondence"],
  );
  const files = await lib.conn.browse(orgA, lee, ids.imConn, "f:ACTIVE!56", "");
  assert.deepEqual(
    files.map((f) => f.name),
    ["Lease.txt", "Note.txt"],
  );
});

test("linking needs the matter, an open matter and a Vault filed under it", opts, async () => {
  const body = { connectionId: ids.imConn, workspaceId: "ws:ACTIVE!55", workspaceName: "Acme v. Harbor", vaultId: ids.otherVault };
  await assert.rejects(
    lib.db.withOrg(orgA, (db) => lib.dms.linkWorkspace(db, orgA, lee, ids.matter, body)),
    (e: Error) => e.message.includes("filed under this matter"),
  );
  await assert.rejects(
    lib.db.withOrg(orgA, (db) => lib.dms.linkWorkspace(db, orgA, walled, ids.matter, { ...body, vaultId: ids.vault })),
    (e: { status?: number }) => e.status === NOT_FOUND,
  );
  ids.link = await lib.db.withOrg(orgA, (db) => lib.dms.linkWorkspace(db, orgA, lee, ids.matter, { ...body, vaultId: ids.vault }));
  const [l] = await lib.db.withOrg(orgA, (db) => lib.dms.dmsLinksFor(db, ids.matter));
  assert.equal(l.workspace_name, "Acme v. Harbor");
  const saveFolder = await lib.db.withOrg(orgA, (db) => db.query<{ save_folder_id: string }>("SELECT save_folder_id FROM dms_links WHERE id = $1", [ids.link]));
  assert.equal(saveFolder.rows[0].save_folder_id, "f:ACTIVE!56");
});

test("a workspace check imports its files with their iManage number and version", opts, async () => {
  assert.equal(await lib.dms.syncLink(orgA, ids.link), SECOND);
  ids.lease = await docByName("Lease.txt");
  ids.note = await docByName("Note.txt");
  const lease = await docRow(ids.lease);
  assert.equal(lease.source_label, "iManage 1001.1");
  assert.equal(lease.source_version, "1");
  assert.equal(await lib.dms.syncLink(orgA, ids.link), 0, "nothing new the second time");
});

test("a new iManage version shows up as a new Whitlock version of the same file", opts, async () => {
  const last = latestIm(LEASE_NO);
  im.docs.set(LEASE_NO, [...(im.docs.get(LEASE_NO) ?? []), { ...last, id: "ACTIVE!1001.2", version: SECOND, text: "Lease. Rent is $12,000 a month." }]);
  await lib.dms.syncDmsLinks(orgA);
  assert.equal(await lib.conn.syncOrg(orgA), FIRST);
  const lease = await docRow(ids.lease);
  assert.equal(lease.version, SECOND);
  assert.equal(lease.source_label, "iManage 1001.2");
  assert.equal(await docByName("Lease (1).txt"), "", "no duplicate file");
});

test("ethical walls carry over: the walled person cannot open imported files", opts, async () => {
  await lib.db.withOrg(orgA, async (db) => {
    const doc = await lib.access.requireDoc(db, sam, ids.lease, "see");
    assert.equal(doc.id, ids.lease);
    await assert.rejects(lib.access.requireDoc(db, walled, ids.lease, "see"), (e: { status?: number }) => e.status === NOT_FOUND);
  });
});

test("save back: a Whitlock file from iManage goes back as the next version, with its profile", opts, async () => {
  await lib.versions.uploadVersion(orgA, lee, ids.lease, new File([Buffer.from("Lease. Rent is $11,500 a month. Marked up.")], "Lease.txt"));
  const r = await lib.dms.saveToDms(orgA, lee, ids.lease);
  assert.equal(r.label, "iManage 1001.3");
  assert.equal(r.created, false);
  assert.equal(latestIm(LEASE_NO).text, "Lease. Rent is $11,500 a month. Marked up.");
  const save = im.saves.slice(-1)[0];
  assert.ok(save.path.endsWith("/documents/ACTIVE!1001.2/versions"), save.path);
  const profile = JSON.parse(save.profile) as { doc_profile: { name: string; extension: string; comment: string } };
  assert.deepEqual(profile.doc_profile, { name: "Lease", extension: "txt", comment: "Saved from Whitlock" });
  const lease = await docRow(ids.lease);
  assert.equal(lease.source_version, "3");
  assert.equal(await lib.conn.syncOrg(orgA), 0, "our own save does not come back as a change");
});

test("save back needs edit access, and someone who has not connected iManage is told to connect", opts, async () => {
  await assert.rejects(lib.dms.saveToDms(orgA, walled, ids.lease), (e: { status?: number }) => e.status === NOT_FOUND);
  await lib.db.withOrg(orgA, (db) => db.query("INSERT INTO vault_members (org_id, vault_id, user_id, role) VALUES ($1, $2, $3, 'edit')", [orgA, ids.vault, sam]));
  await assert.rejects(lib.dms.saveToDms(orgA, sam, ids.lease), (e: Error) => e.message.includes("Connect iManage or NetDocuments"));
});

test("a draft made in Whitlock goes into the matter workspace as a new document", opts, async () => {
  const { textToDocx } = await import("../lib/docx");
  const { ingestBuffer } = await import("../lib/vaults");
  const data = await textToDocx(["Draft motion to dismiss."], "Motion");
  const r = await ingestBuffer({ orgId: orgA, userId: lee, vaultId: ids.vault, filename: "Motion to dismiss.docx", data });
  ids.draft = r.documentId ?? "";
  const saved = await lib.dms.saveToDms(orgA, lee, ids.draft);
  assert.equal(saved.created, true);
  assert.equal(saved.label, "iManage 1003.1");
  assert.ok(im.saves.slice(-1)[0].path.endsWith("/folders/ACTIVE!56/documents"));
  const draft = await docRow(ids.draft);
  assert.deepEqual({ provider: draft.source_provider, id: draft.source_id }, { provider: "imanage", id: "ACTIVE!1003.1" });
  assert.equal(await lib.dms.syncLink(orgA, ids.link), 0, "the saved draft is not imported a second time");
});

test("a redline from the Word add-in becomes Whitlock and iManage version 2", opts, async () => {
  const { textToDocx } = await import("../lib/docx");
  const files = await lib.db.withOrg(orgA, (db) => lib.dms.wordTargets(db, lee, "Motion"));
  assert.deepEqual(
    files.map((f) => f.filename),
    ["Motion to dismiss.docx"],
  );
  assert.deepEqual(await lib.db.withOrg(orgA, (db) => lib.dms.wordTargets(db, walled, "Motion")), [], "walled people see nothing");
  const redlined = await textToDocx(["Draft motion to dismiss. Redlined by opposing counsel."], "Motion");
  const r = await lib.dms.saveFromWord(orgA, lee, { documentId: ids.draft, data: redlined.toString("base64") });
  assert.equal(r.whitlockVersion, SECOND);
  assert.equal(r.label, "iManage 1003.2");
  assert.equal(latestIm(NEW_NO).version, SECOND);
});

test("when the iManage save fails, the message says what was kept, and trying again adds no second version", opts, async () => {
  const { textToDocx } = await import("../lib/docx");
  const data = (await textToDocx(["Draft motion to dismiss. Final."], "Motion")).toString("base64");
  im.down = true;
  await assert.rejects(lib.dms.saveFromWord(orgA, lee, { documentId: ids.draft, data }), (e: Error) => e.message.includes("Whitlock has it as version 3"));
  await assert.rejects(lib.dms.saveFromWord(orgA, lee, { documentId: ids.draft, data }));
  im.down = false;
  const r = await lib.dms.saveFromWord(orgA, lee, { documentId: ids.draft, data });
  assert.equal(r.whitlockVersion, THIRD);
  assert.equal((await docRow(ids.draft)).version, THIRD);
});

test("a file deleted from the Vault stays deleted", opts, async () => {
  assert.equal(await lib.dms.syncLink(orgA, ids.link), 0);
  await lib.db.withOrg(orgA, (db) => db.query("DELETE FROM documents WHERE id = $1", [ids.note]));
  assert.equal(await lib.dms.syncLink(orgA, ids.link), 0);
  assert.equal(await docByName("Note.txt"), "");
});

test("a link stops, and says so, when its Vault moves to another matter", opts, async () => {
  const add = (n: number) => {
    im.docs.set(n, [{ id: `ACTIVE!${n}.1`, document_number: n, version: 1, name: `Late ${n}`, extension: "txt", text: `Late file ${n}.` }]);
    im.folderDocs.add(n);
  };
  add(LATE_NO);
  const move = (matter: string | null) => lib.db.withOrg(orgA, (db) => db.query("UPDATE vaults SET matter_id = $2 WHERE id = $1", [ids.vault, matter]));
  await move(null);
  assert.equal(await lib.dms.syncLink(orgA, ids.link), 0);
  const [l] = await lib.db.withOrg(orgA, (db) => lib.dms.dmsLinksFor(db, ids.matter));
  assert.ok(l.last_error?.includes("moved to another matter"), l.last_error ?? "");
  await move(ids.matter);
  assert.equal(await lib.dms.syncLink(orgA, ids.link), FIRST, "moving it back starts it again");
});

test("a folder longer than one page, and a workspace longer than one check, all come in", opts, async () => {
  const { newFiles } = lib.dms;
  const list = async (folder: string) =>
    Object.assign(
      Array.from({ length: BIG }, (_, i) => ({ id: `${folder}-${i}`, name: `${i}.txt`, folder: false, size: 1, modified: "", importable: true })),
      {},
    );
  const have = new Set<string>();
  const first = await newFiles(list, "f", (id) => !have.has(id));
  assert.ok(first.note?.includes("The rest will follow"));
  first.fresh.forEach((id) => have.add(id));
  const second = await newFiles(list, "f", (id) => !have.has(id));
  assert.equal(first.fresh.length + second.fresh.length, BIG);
  assert.equal(second.note, null);

  Array.from({ length: PAGE }, (_, i) => PAGED_FROM + i).forEach((n) => {
    im.docs.set(n, [{ id: `ACTIVE!${n}.1`, document_number: n, version: 1, name: `Paged ${n}`, extension: "txt", text: "x" }]);
    im.folderDocs.add(n);
  });
  const files = await lib.conn.browse(orgA, lee, ids.imConn, "f:ACTIVE!56", "");
  assert.equal(files.length, im.folderDocs.size);
  Array.from({ length: PAGE }, (_, i) => im.folderDocs.delete(PAGED_FROM + i));
});

test("NetDocuments: Basic auth sign-in, cabinet and workspace browse, import, sync and save back", opts, async () => {
  const start = lib.conn.startAuth("netdocuments");
  assert.ok(start.url.startsWith("https://nd-auth.test/neWeb2/OAuth.aspx?"));
  ids.ndConn = await lib.conn.finishAuth(orgA, lee, "netdocuments", "code", start.verifier);
  assert.equal(nd.tokenAuth, `Basic ${Buffer.from("nd-client:nd-secret").toString("base64")}`);
  const cabs = await lib.conn.browse(orgA, lee, ids.ndConn, "", "");
  assert.equal(cabs[0].id, "cab:NG-CAB1");
  const ws = await lib.conn.browse(orgA, lee, ids.ndConn, "cab:NG-CAB1", "");
  assert.deepEqual(ws[0], { id: "f:4800-0000-0001", name: "Acme v. Harbor", folder: true, size: 0, modified: "", importable: false });
  const link = await lib.db.withOrg(orgA, (db) =>
    lib.dms.linkWorkspace(db, orgA, lee, ids.matter, { connectionId: ids.ndConn, workspaceId: ws[0].id, workspaceName: ws[0].name, vaultId: ids.vault }),
  );
  assert.equal(await lib.dms.syncLink(orgA, link), FIRST);
  ids.ndDoc = await docByName("NDA.txt");
  assert.equal((await docRow(ids.ndDoc)).source_label, "NetDocuments 4824-1234-5678 v1");
  nd.text = "NDA. Three year term.";
  nd.version = SECOND;
  await lib.conn.syncOrg(orgA);
  assert.equal((await docRow(ids.ndDoc)).version, SECOND);
  await lib.versions.uploadVersion(orgA, lee, ids.ndDoc, new File([Buffer.from("NDA. Three year term. Signed.")], "NDA.txt"));
  const saved = await lib.dms.saveToDms(orgA, lee, ids.ndDoc);
  assert.equal(saved.label, "NetDocuments 4824-1234-5678 v3");
  assert.equal(nd.text, "NDA. Three year term. Signed.");
  assert.equal((await docRow(ids.ndDoc)).version, THIRD);
  assert.equal(await lib.conn.syncOrg(orgA), 0);
  assert.notEqual(FOURTH, (await docRow(ids.ndDoc)).version);
});

test("only the person who linked a workspace or a matter lead can unlink it", opts, async () => {
  await assert.rejects(
    lib.db.withOrg(orgA, (db) => lib.dms.unlinkWorkspace(db, orgA, sam, "member", ids.link)),
    (e: Error) => e.message.includes("Only the person who linked it"),
  );
  await lib.db.withOrg(orgA, (db) => lib.dms.unlinkWorkspace(db, orgA, lee, "owner", ids.link));
  const links = await lib.db.withOrg(orgA, (db) => lib.dms.dmsLinksFor(db, ids.matter));
  assert.equal(links.length, FIRST, "the NetDocuments link stays");
  assert.ok(await docByName("Lease.txt"), "imported files stay");
});
