// Vaults when things go wrong: jobs that stop halfway and start again, zips inside zips, emails inside
// emails, scanned pages in a typed PDF, new versions, and who can see shared work after a Vault moves or goes.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { pdfWith } from "./helpers/pdf";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
process.env.STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "wl-fix-vault-"));
process.env.JOB_WORKER = "off";
delete process.env.S3_BUCKET;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.VOYAGE_API_KEY;

const org = randomUUID();
const [olive, adam] = [randomUUID(), randomUUID()];
const LONG = "This agreement is made between the Landlord and the Tenant on the first of March.";

type Lib = {
  db: typeof import("../lib/db");
  up: typeof import("../lib/uploads");
  vaults: typeof import("../lib/vaults");
  versions: typeof import("../lib/versions");
  storage: typeof import("../lib/storage");
  matters: typeof import("../lib/matters");
  spaces: typeof import("../lib/spaces");
  chats: typeof import("../lib/chats");
  ocr: typeof import("../lib/ocr");
};
let L: Lib;

before(async () => {
  if (!url) return;
  await (await import("../scripts/migrate")).migrate(url);
  L = {
    db: await import("../lib/db"),
    up: await import("../lib/uploads"),
    vaults: await import("../lib/vaults"),
    versions: await import("../lib/versions"),
    storage: await import("../lib/storage"),
    matters: await import("../lib/matters"),
    spaces: await import("../lib/spaces"),
    chats: await import("../lib/chats"),
    ocr: await import("../lib/ocr"),
  };
  await L.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Repair firm')", [org]);
  for (const [id, role] of [[olive, "member"], [adam, "admin"]]) {
    await L.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'T', 'x')", [id, `${id}@example.com`]);
    await L.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3)", [org, id, role]);
  }
});

after(async () => {
  if (!url) return;
  server.closeAllConnections();
  server.close();
  await L.db.query("DELETE FROM jobs WHERE org_id = $1", [org]);
  await L.db.query("DELETE FROM organizations WHERE id = $1", [org]);
  await L.db.query("DELETE FROM users WHERE id = ANY($1)", [[olive, adam]]);
  await L.db.getPool().end();
});

type Row = Record<string, unknown> & { id: string };
const sql = async <T = Row>(text: string, args: unknown[] = []) => L.db.withOrg(org, async (db) => (await db.query<T & object>(text, args)).rows as T[]);
const one = async (text: string, args: unknown[] = []) => (await sql(text, args))[0];
const vault = async (matter: string | null = null, visibility = "firm") => (await one("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'V', $2, $3, $4) RETURNING id", [org, olive, visibility, matter])).id;
const matter = async () => (await one("INSERT INTO matters (org_id, name) VALUES ($1, 'M') RETURNING id", [org])).id;
const docs = (v: string) => sql("SELECT id, filename, status, error, parent_id, storage_key FROM documents WHERE vault_id = $1 ORDER BY created_at", [v]);
const items = (batch: string) => sql<{ id: string; filename: string; status: string; error: string | null; kind: string; storage_key: string; document_id: string | null }>("SELECT * FROM upload_items WHERE batch_id = $1 ORDER BY created_at, filename", [batch]);
const jobs = async (kind: string, doc: string) => (await L.db.query<{ unique_key: string }>("SELECT unique_key FROM jobs WHERE kind = $1 AND payload->>'documentId' = $2", [kind, doc])).length;

/** Send one file to storage, without reading it yet. */
async function send(vaultId: string, name: string, data: Buffer) {
  const b = await L.up.createBatch(org, olive, vaultId, null, [{ name, size: data.length }]);
  await L.storage.putFile(L.up.uploadKey(org, b.items[0].id), data);
  await L.up.markSent(org, olive, b.items[0].id);
  return { batch: b.batchId, id: b.items[0].id, key: L.up.uploadKey(org, b.items[0].id) };
}
/** As if the server stopped before the item was marked done. */
const stopped = (id: string) => sql("UPDATE upload_items SET status = 'processing', document_id = NULL WHERE id = $1", [id]);
const mail = (subject: string, files: { name: string; data: Buffer }[]) =>
  Buffer.from(
    [
      `Subject: ${subject}`, "From: a@example.com", "To: b@example.com", "MIME-Version: 1.0", 'Content-Type: multipart/mixed; boundary="XX"', "",
      "--XX", "Content-Type: text/plain", "", `Body of ${subject}`,
      ...files.flatMap((f) => ["--XX", `Content-Type: application/octet-stream; name="${f.name}"`, `Content-Disposition: attachment; filename="${f.name}"`, "Content-Transfer-Encoding: base64", "", f.data.toString("base64")]),
      "--XX--", "",
    ].join("\r\n"),
  );

test("a file whose reading stopped halfway is read again into the same document, and its stored copy stays", opts, async () => {
  const v = await vault();
  const sent = await send(v, "lease.txt", Buffer.from(LONG));
  const half = await one("INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status, content_hash) VALUES ($1, $2, 'lease.txt', 'text/plain', 5, $3, 'processing', encode(sha256($4::bytea), 'hex')) RETURNING id", [org, v, sent.key, Buffer.from(LONG)]);
  await stopped(sent.id);
  await L.up.runUploadItem(org, sent.id, olive);
  assert.deepEqual((await docs(v)).map((d) => [d.id, d.status]), [[half.id, "ready"]]);
  assert.equal((await items(sent.batch))[0].status, "ready");
  assert.equal((await L.storage.getFile(sent.key)).toString(), LONG);
});

test("a job that starts over after the file was read keeps the file and adds no copies, attachments included", opts, async () => {
  const v = await vault();
  const sent = await send(v, "note.eml", mail("Outer", [{ name: "a.txt", data: Buffer.from("Attached words.") }]));
  const again = async () => {
    await stopped(sent.id);
    await L.up.runUploadItem(org, sent.id, olive);
  };
  await L.up.runUploadItem(org, sent.id, olive);
  await again();
  const rows = await items(sent.batch);
  assert.deepEqual(rows.map((r) => [r.filename, r.status]).sort(), [["a.txt", "uploaded"], ["note.eml", "ready"]]);
  await L.up.runUploadItem(org, rows.find((r) => r.filename === "a.txt")!.id, olive);
  await again();
  assert.deepEqual((await docs(v)).map((d) => [d.filename, d.status]), [["note.eml", "ready"], ["a.txt", "ready"]]);
  assert.ok((await L.storage.getFile(sent.key)).length);
  const copy = await send(v, "copy.eml", await L.storage.getFile(sent.key));
  await L.up.runUploadItem(org, copy.id, olive);
  assert.equal((await items(copy.batch))[0].status, "duplicate", "a real copy is still skipped");
  assert.equal(await L.storage.fileSize(copy.key), null);
});

test("a file the job gave up on can be tried again", opts, async () => {
  const v = await vault();
  const sent = await send(v, "lease.txt", Buffer.from(LONG));
  await sql("INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, 'lease.txt', 'text/plain', 5, $3, 'processing')", [org, v, sent.key]);
  await stopped(sent.id);
  await L.up.uploadItemFailed(org, sent.id);
  const [row] = await items(sent.batch);
  assert.equal(row.status, "failed");
  assert.match(row.error ?? "", /try it again/);
  assert.equal((await docs(v))[0].status, "failed");
  await L.up.retryItem(org, olive, sent.id);
  await L.up.runUploadItem(org, sent.id, olive);
  assert.deepEqual((await docs(v)).map((d) => d.status), ["ready"]);
  await L.up.uploadItemFailed(org, sent.id);
  assert.equal((await items(sent.batch))[0].status, "ready", "a finished file is left alone");
});

test("unpacking a zip again lists each file once and finishes the ones that were waiting", opts, async () => {
  const v = await vault();
  const zip = new JSZip();
  ["one.txt", "two.txt", "three.exe"].forEach((n) => zip.file(n, `Words of ${n}`));
  const data = await zip.generateAsync({ type: "nodebuffer" });
  const sent = await send(v, "room.zip", data);
  await L.up.runUploadItem(org, sent.id, olive);
  await sql("UPDATE upload_items SET status = 'waiting' WHERE batch_id = $1 AND filename = 'two.txt'", [sent.batch]);
  await L.storage.putFile(sent.key, data);
  await stopped(sent.id);
  await L.up.runUploadItem(org, sent.id, olive);
  assert.deepEqual((await items(sent.batch)).map((r) => [r.filename, r.status]).sort(), [["one.txt", "uploaded"], ["room.zip", "expanded"], ["three.exe", "failed"], ["two.txt", "uploaded"]]);
});

test("zips inside zips are opened a few levels down, then refused with a reason", opts, async () => {
  const v = await vault();
  const nest = async (depth: number): Promise<Buffer> => {
    const zip = new JSZip();
    zip.file(depth > 1 ? "in.zip" : "in.txt", depth > 1 ? await nest(depth - 1) : "deep");
    return zip.generateAsync({ type: "nodebuffer" });
  };
  const sent = await send(v, "in.zip", await nest(L.up.MAX_ZIP_DEPTH + 2));
  const runAll = async (): Promise<void> => {
    const next = (await items(sent.batch)).find((r) => r.status === "uploaded");
    if (!next) return;
    await L.up.runUploadItem(org, next.id, olive);
    return runAll();
  };
  await runAll();
  const rows = await items(sent.batch);
  assert.equal(rows.filter((r) => r.status === "expanded").length, L.up.MAX_ZIP_DEPTH);
  assert.match(rows.find((r) => r.status === "failed")?.error ?? "", /zips deep/);
});

test("an email inside an email brings its own files, and the email names what could not be added", opts, async () => {
  const v = await vault();
  const inner = mail("Inner", [{ name: "deep.txt", data: Buffer.from("Deep words.") }]);
  const r = await L.vaults.ingestFile(org, olive, v, new File([new Uint8Array(mail("Outer", [{ name: "inner.eml", data: inner }, { name: "tool.exe", data: Buffer.from("x") }]))], "outer.eml"));
  const all = await docs(v);
  assert.deepEqual(all.map((d) => d.filename), ["outer.eml", "inner.eml", "deep.txt"]);
  assert.deepEqual(all.map((d) => d.parent_id), [null, all[0].id, all[1].id]);
  assert.equal(r.ok, true);
  assert.match(String(all[0].error), /tool\.exe \(Unsupported/);
  assert.equal(all[1].error, null);
});

test("a new version is read for contract dates and meaning search, and the duplicate check follows it", opts, async () => {
  const v = await vault();
  await sql("UPDATE vaults SET tracks_contracts = true WHERE id = $1", [v]);
  const [one1, two] = [Buffer.from(`${LONG} It ends in 2027.`), Buffer.from(`${LONG} It ends in 2031.`)];
  const doc = (await L.vaults.ingestBuffer({ orgId: org, userId: olive, vaultId: v, filename: "a.txt", data: one1 })).documentId!;
  await L.db.query("DELETE FROM jobs WHERE org_id = $1", [org]);
  process.env.VOYAGE_API_KEY = "test";
  try {
    await L.versions.saveVersion(org, olive, doc, "a.txt", two);
  } finally {
    delete process.env.VOYAGE_API_KEY;
  }
  assert.equal(await jobs("contract-terms", doc), 1);
  assert.equal(await jobs("embed", doc), 1);
  const add = (data: Buffer) => L.vaults.ingestBuffer({ orgId: org, userId: olive, vaultId: v, filename: "b.txt", data, skipExact: true });
  assert.equal((await add(two)).duplicateOf?.id, doc, "a copy of the current version is skipped");
  assert.equal((await add(one1)).ok, true, "the first version can be added as its own file");
});

test("a version upload that starts over after saving does not save the version twice", opts, async () => {
  const v = await vault();
  const doc = (await L.vaults.ingestBuffer({ orgId: org, userId: olive, vaultId: v, filename: "a.txt", data: Buffer.from("First words.") })).documentId!;
  const data = Buffer.from("Second words.");
  const since = new Date(Date.now() - 1000);
  assert.equal(await L.versions.finishVersion(org, olive, doc, data, since), false);
  await L.versions.saveVersion(org, olive, doc, "a.txt", data);
  const { storage_key: key } = await one("SELECT id, storage_key FROM documents WHERE id = $1", [doc]);
  await L.storage.putFile(String(key), Buffer.from("First words."));
  assert.equal(await L.versions.finishVersion(org, olive, doc, data, since), true);
  assert.equal((await L.storage.getFile(String(key))).toString(), "Second words.");
  assert.equal((await one("SELECT id, version FROM documents WHERE id = $1", [doc])).version, 2);
});

/** A stand-in for the AI service: answers each page of the PDF it gets, and remembers the pages. Or refuses. */
const reader = { sent: [] as string[][], refuse: false };
const server = createServer((req, res) => {
  const parts: Buffer[] = [];
  req.on("data", (d) => parts.push(d));
  req.on("end", async () => {
    if (reader.refuse) return res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "no" } }));
    const body = JSON.parse(Buffer.concat(parts).toString()) as { messages: { content: { source?: { data: string } }[] }[] };
    const { readFile } = await import("../lib/parse-file");
    const pages = await readFile(Buffer.from(body.messages[0].content[0].source!.data, "base64"), "application/pdf");
    reader.sent.push(pages);
    const text = pages.map((_, i) => `=== Page ${i + 1} ===\nScanned words ${reader.sent.length}.${i + 1}`).join("\n");
    const events = [
      { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "m", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } },
      { type: "message_stop" },
    ];
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""));
  });
});
async function withReader(run: () => Promise<void>) {
  if (!server.listening) await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  process.env.ANTHROPIC_API_KEY = "test";
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    await run();
  } finally {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_BASE_URL;
  }
}
const pagesOf = async (doc: string) => (await sql<{ text: string }>("SELECT text FROM document_pages WHERE document_id = $1 ORDER BY page_no", [doc])).map((p) => p.text);

test("the scanned pages of a typed PDF are read in small parts, and the typed pages stay as they are", opts, async () => {
  const v = await vault();
  await withReader(async () => {
    const data = pdfWith([LONG, ...Array.from({ length: 12 }, () => ""), LONG]);
    const doc = (await L.vaults.ingestBuffer({ orgId: org, userId: olive, vaultId: v, filename: "mixed.pdf", data })).documentId!;
    assert.match(String((await docs(v))[0].error), /pages 2-13/);
    assert.equal(await jobs("ocr", doc), 1);
    await L.ocr.ocrDocument(org, olive, doc);
    assert.deepEqual(reader.sent.map((p) => p.length), [10, 2], "only the scanned pages are sent, ten at a time");
    const pages = await pagesOf(doc);
    assert.deepEqual([pages[0], pages[1], pages[10], pages[11], pages[12], pages[13]], [LONG, "Scanned words 1.1", "Scanned words 1.10", "Scanned words 2.1", "Scanned words 2.2", LONG]);
    const [row] = await docs(v);
    assert.equal(row.status, "ready");
    assert.match(String(row.error), /pages 2-13 was read from scans/);
  });
});

test("when scans cannot be read, the typed pages stay usable and the note names the missing ones", opts, async () => {
  const v = await vault();
  await sql("UPDATE vaults SET tracks_contracts = true WHERE id = $1", [v]);
  reader.refuse = true;
  await withReader(async () => {
    const doc = (await L.vaults.ingestBuffer({ orgId: org, userId: olive, vaultId: v, filename: "mixed.pdf", data: pdfWith([LONG, ""]) })).documentId!;
    await assert.rejects(L.ocr.ocrDocument(org, olive, doc));
    await L.ocr.ocrFailed(org, doc, "no answer");
    const [row] = await docs(v);
    assert.deepEqual([row.status, (await pagesOf(doc))[0]], ["ready", LONG]);
    assert.match(String(row.error), /page 2 could not be read/);
    assert.equal(await jobs("contract-terms", doc), 1);
  });
});

test("passage search finds accented, Cyrillic and Chinese words", opts, async () => {
  const v = await vault();
  const add = (name: string, text: string) => L.vaults.ingestBuffer({ orgId: org, userId: olive, vaultId: v, filename: name, data: Buffer.from(text) });
  await add("fr.txt", "La clause de résiliation prend effet en juin.");
  await add("ru.txt", "Этот договор аренды действует один год.");
  await add("zh.txt", "双方可以协商解除本合同。");
  await add("en.txt", "Bail is set by the court.");
  const find = async (q: string) => (await L.db.withOrg(org, (db) => L.vaults.searchChunks(db, v, q, 5))).map((h) => h.filename);
  assert.deepEqual(await find("résiliation"), ["fr.txt"]);
  assert.deepEqual(await find("договор"), ["ru.txt"]);
  assert.deepEqual(await find("什么时候解除合同"), ["zh.txt"]);
  assert.deepEqual(await find("bail"), ["en.txt"]);
  assert.deepEqual(await find("?!"), []);
});

test("threads of a deleted Vault stay with their owner only", opts, async () => {
  const v = await vault(null, "private");
  const chat = (await one("INSERT INTO chats (org_id, user_id, vault_id, title, shared) VALUES ($1, $2, $3, 'T', true) RETURNING id", [org, olive, v])).id;
  await L.db.withOrg(org, (db) => L.vaults.deleteVault(db, v));
  assert.equal(await L.chats.getSharedChat(org, adam, chat), null);
  assert.ok(await L.chats.getSharedChat(org, olive, chat));
});

async function room() {
  const [from, to] = [await matter(), await matter()];
  const v = await vault(from);
  const doc = (await L.vaults.ingestBuffer({ orgId: org, userId: olive, vaultId: v, filename: "lease.txt", data: Buffer.from(LONG) })).documentId!;
  const chat = (await one("INSERT INTO chats (org_id, user_id, vault_id, matter_id, title) VALUES ($1, $2, $3, $4, 'T') RETURNING id", [org, olive, v, from])).id;
  const draft = (await one("INSERT INTO messages (org_id, chat_id, role, content, mode) VALUES ($1, $2, 'assistant', 'D', 'draft') RETURNING id", [org, chat])).id;
  const space = (await one("INSERT INTO spaces (org_id, matter_id, name) VALUES ($1, $2, 'Room') RETURNING id", [org, from])).id;
  await L.db.withOrg(org, async (db) => {
    const s = await L.spaces.requireSpace(db, olive, space);
    await L.spaces.addItem(db, org, olive, s, "document", doc);
    await L.spaces.addItem(db, org, olive, s, "chat", chat);
    await L.spaces.addItem(db, org, olive, s, "draft", draft);
  });
  /** What a guest of the Space can reach. */
  const seen = () =>
    L.db.withOrg(org, async (db) => {
      const all = await L.spaces.spaceItems(db, space);
      return [all.documents.length, all.chats.length, all.drafts.length, (await L.spaces.guestSources(db, space, "agreement")).length, Number(!!(await L.spaces.guestDocument(db, space, doc))), Number(!!(await L.spaces.guestDraft(db, space, draft)))];
    });
  const count = async () => (await sql("SELECT id FROM space_items WHERE space_id = $1", [space])).length;
  return { from, to, v, seen, count };
}

test("moving a Vault to another matter takes its shared items out of the old matter's Spaces", opts, async () => {
  const r = await room();
  assert.deepEqual(await r.seen(), [1, 1, 1, 1, 1, 1]);
  const file = (to: string | null) => L.db.withOrg(org, (db) => L.matters.fileVault(db, org, olive, r.v, to));
  assert.equal(await file(r.from), 0, "saving the same matter changes nothing");
  assert.equal(await r.count(), 3);
  assert.equal(await file(r.to), 3);
  assert.equal(await r.count(), 0);
  await file(r.from);
  assert.deepEqual(await r.seen(), [0, 0, 0, 0, 0, 0], "moving it back does not share it again");
});

test("a Space only shows work that is still filed under its matter", opts, async () => {
  const r = await room();
  await sql("UPDATE vaults SET matter_id = $2 WHERE id = $1", [r.v, r.to]);
  await sql("UPDATE chats SET matter_id = $2 WHERE vault_id = $1", [r.v, r.to]);
  assert.deepEqual(await r.seen(), [0, 0, 0, 0, 0, 0]);
  const orphan = (await one("INSERT INTO chats (org_id, user_id, title, shared) VALUES ($1, $2, 'Old', true) RETURNING id", [org, olive])).id;
  const plain = (await one(`INSERT INTO chats (org_id, user_id, title, shared, sources) VALUES ($1, $2, 'Plain', true, '{"vault": false}') RETURNING id`, [org, olive])).id;
  await L.db.query(fs.readFileSync("db/migrations/045_tidy_shares_and_versions.sql", "utf8"));
  assert.equal(await r.count(), 0);
  assert.equal(await L.chats.getSharedChat(org, adam, orphan), null);
  assert.ok(await L.chats.getSharedChat(org, adam, plain));
});

test("someone behind a matter's wall cannot change its legal hold, admins included", opts, async () => {
  const m = await matter();
  const hold = () => L.db.withOrg(org, (db) => L.matters.setHold(db, org, adam, m, true, "Claim"));
  assert.equal((await hold()).hold, true);
  await sql("INSERT INTO walls (org_id, matter_id, user_id) VALUES ($1, $2, $3)", [org, m, adam]);
  await assert.rejects(hold(), (e: { status?: number }) => e.status === 404);
});
