// Vaults at deal size: direct uploads, folders, zips (with ZIP64), emails with attachments,
// duplicates, retries, the fair job queue, search filters, vector search and history filters.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const OK = 200;
const NOT_FOUND = 404;
const DIMS = 1024;
const BIG_TABLE = 100_000;
const ONE_SECOND = 1000;
const TIMED_RUNS = 3;
const RUNNING_A = 5;
const QUEUED_A = 20;
const WORDS_IN_TEXT = 80;
const MB = 1_048_576;
const TOO_BIG = 300;
const HITS = 10;
const WORD_KINDS = 17;
const SMALL = 10;
const TINY = 5;
const THREE = 3;
const HALF = 2;
const THIRD_REFUSED = 2;
const TWO_FILES = 2;
const says = (text: string) => (e: Error) => e.message.includes(text);

const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), "wl-deal-"));
process.env.STORAGE_DIR = storageDir;
delete process.env.S3_BUCKET;
delete process.env.ANTHROPIC_API_KEY;

const org = randomUUID();
const otherOrg = randomUUID();
const owner = randomUUID();
const outsider = randomUUID();

type Lib = {
  db: typeof import("../lib/db");
  up: typeof import("../lib/uploads");
  zip: typeof import("../lib/zip-index");
  jobs: typeof import("../lib/jobs");
  vaults: typeof import("../lib/vaults");
  embed: typeof import("../lib/embed");
  history: typeof import("../lib/history");
};
let lib: Lib;

// A stand-in for Voyage: a bag of words where "cancel", "terminate" and "end" share a slot,
// so a meaning search for "cancel" finds a passage that only says "terminate".
const SAME = new Map([
  ["cancel", "terminate"],
  ["end", "terminate"],
]);
const slot = (w: string) => createHash("md5").update(SAME.get(w) ?? w).digest().readUInt32BE(0) % DIMS;
function fakeEmbedding(text: string): number[] {
  const v = new Array<number>(DIMS).fill(0);
  text
    .toLowerCase()
    .split(" ")
    .map((w) => w.split("").filter((c) => c >= "a" && c <= "z").join(""))
    .filter(Boolean)
    .forEach((w) => {
      v[slot(w)] += 1;
    });
  const norm = Math.sqrt(v.reduce((n, x) => n + x * x, 0)) || 1;
  return v.map((x) => x / norm);
}
const embedCalls: string[] = [];
const voyage = http.createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on("data", (c: Buffer) => chunks.push(c));
  req.on("end", () => {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { input: string[]; input_type: string };
    embedCalls.push(body.input_type);
    const data = body.input.map((t, index) => ({ index, embedding: fakeEmbedding(t) }));
    res.writeHead(OK, { "Content-Type": "application/json" }).end(JSON.stringify({ data }));
  });
});

before(async () => {
  if (!url) return;
  await new Promise<void>((done) => voyage.listen(0, "127.0.0.1", done));
  process.env.VOYAGE_URL = `http://127.0.0.1:${(voyage.address() as AddressInfo).port}`;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  await import("../lib/job-handlers");
  lib = {
    db: await import("../lib/db"),
    up: await import("../lib/uploads"),
    zip: await import("../lib/zip-index"),
    jobs: await import("../lib/jobs"),
    vaults: await import("../lib/vaults"),
    embed: await import("../lib/embed"),
    history: await import("../lib/history"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Deal firm'), ($2, 'Other firm')", [org, otherOrg]);
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Dee Deal', 'x'), ($3, $4, 'Oz Other', 'x')", [
    owner,
    `${owner}@example.com`,
    outsider,
    `${outsider}@example.com`,
  ]);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($3, $4, 'owner')", [org, owner, otherOrg, outsider]);
});

after(async () => {
  voyage.close();
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[org, otherOrg]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[owner, outsider]]);
  await lib.db.query("DELETE FROM jobs WHERE kind = 'fair-test'");
  fs.rmSync(storageDir, { recursive: true, force: true });
  await lib.db.getPool().end();
});

async function newVault(name: string): Promise<string> {
  const r = await lib.db.withOrg(org, (db) => db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by) VALUES ($1, $2, $3) RETURNING id", [org, name, owner]));
  return r.rows[0].id;
}

const stream = (data: Buffer) => new Blob([new Uint8Array(data)]).stream();

type Send = { name: string; data: Buffer; path?: string };

/** Upload like the browser does: ask for rows, send each file, say it is done, then run the jobs. */
async function upload(vaultId: string, files: Send[], folderId: string | null = null) {
  const b = await lib.up.createBatch(
    org,
    owner,
    vaultId,
    folderId,
    files.map((f) => ({ name: f.name, size: f.data.length, path: f.path })),
  );
  await b.items.reduce(async (prev, t) => {
    await prev;
    const f = files[t.index ?? -1];
    await lib.up.receiveData(org, owner, t.id, stream(f.data));
    await lib.up.markSent(org, owner, t.id);
  }, Promise.resolve());
  await lib.jobs.drainJobs();
  return b;
}

const items = (batchId: string) =>
  lib.db.withOrg(org, async (db) =>
    (
      await db.query<{ id: string; filename: string; folder_path: string; status: string; error: string | null; document_id: string | null; duplicate_of: string | null; kind: string }>(
        "SELECT id, filename, folder_path, status, error, document_id, duplicate_of, kind FROM upload_items WHERE batch_id = $1 ORDER BY created_at, filename",
        [batchId],
      )
    ).rows,
  );

const docs = (vaultId: string) =>
  lib.db.withOrg(org, async (db) =>
    (
      await db.query<{ id: string; filename: string; status: string; folder: string | null; doc_type: string; parent_id: string | null; duplicate_of: string | null }>(
        `SELECT d.id, d.filename, d.status, f.name AS folder, d.doc_type, d.parent_id, d.duplicate_of
           FROM documents d LEFT JOIN folders f ON f.id = d.folder_id WHERE d.vault_id = $1 ORDER BY d.filename`,
        [vaultId],
      )
    ).rows,
  );

const words = (seed: string, n: number) => Array.from({ length: n }, (_, i) => `${seed}${i % WORD_KINDS} word${i}`).join(" ");

function eml(subject: string, body: string, attachment: { name: string; text: string }): Buffer {
  const b = "XBOUNDARYX";
  return Buffer.from(
    [
      "From: Ann Seller <ann@seller.example>",
      "To: Bob Buyer <bob@buyer.example>",
      `Subject: ${subject}`,
      "Date: Tue, 01 Dec 2026 10:00:00 +0000",
      "MIME-Version: 1.0",
      `Content-Type: multipart/mixed; boundary="${b}"`,
      "",
      `--${b}`,
      "Content-Type: text/plain; charset=utf-8",
      "",
      body,
      `--${b}`,
      `Content-Type: text/plain; name="${attachment.name}"`,
      `Content-Disposition: attachment; filename="${attachment.name}"`,
      "Content-Transfer-Encoding: base64",
      "",
      Buffer.from(attachment.text).toString("base64"),
      `--${b}--`,
      "",
    ].join("\r\n"),
  );
}

async function makeZip(files: Record<string, Buffer | string>, zip64 = false): Promise<Buffer> {
  if (zip64) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wl-zip-"));
    Object.entries(files).forEach(([name, data]) => {
      fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
      fs.writeFileSync(path.join(dir, name), data);
    });
    const out = path.join(dir, "out.zip");
    // -fz forces the ZIP64 format even for a small zip.
    execFileSync("zip", ["-q", "-r", "-fz", out, ...Object.keys(files)], { cwd: dir });
    const data = fs.readFileSync(out);
    fs.rmSync(dir, { recursive: true, force: true });
    return data;
  }
  const JSZip = (await import("jszip")).default;
  const z = new JSZip();
  Object.entries(files).forEach(([name, data]) => z.file(name, data));
  return z.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

test("the zip reader lists files with folders and reads each one, also in ZIP64", opts, async () => {
  const files = { "Room/a.txt": "alpha", "Room/Sub/b.txt": "bravo ".repeat(WORDS_IN_TEXT), "c.md": "charlie" };
  await [false, true].reduce(async (prev, zip64) => {
    await prev;
    const data = await makeZip(files, zip64);
    const read = async (start: number, length: number) => data.subarray(start, start + length);
    const entries = await lib.zip.readZipIndex(read, data.length);
    assert.deepEqual(entries.map((e) => e.name).sort(), Object.keys(files).sort(), `names (zip64: ${zip64})`);
    const texts = await Promise.all(entries.map(async (e) => [e.name, (await lib.zip.readZipEntry(read, e, MB)).toString()]));
    assert.deepEqual(Object.fromEntries(texts), files);
  }, Promise.resolve());
  const junk = Buffer.from("not a zip at all");
  await assert.rejects(() => lib.zip.readZipIndex(async (s, l) => junk.subarray(s, s + l), junk.length), lib.zip.ZipError);
  const big = await makeZip({ "big.txt": "x".repeat(MB) });
  const read = async (s: number, l: number) => big.subarray(s, s + l);
  const [entry] = await lib.zip.readZipIndex(read, big.length);
  await assert.rejects(() => lib.zip.readZipEntry(read, entry, MB / HALF), says("larger than the limit"));
});

test("files go straight to storage, keep their folders, and exact copies are skipped", opts, async () => {
  const vaultId = await newVault("Folder upload");
  const b = await upload(vaultId, [
    { name: "a.txt", path: "Deal/Leases/a.txt", data: Buffer.from("Lease for the warehouse. Rent is $10 a month.") },
    { name: "b.txt", path: "Deal/b.txt", data: Buffer.from("Supply agreement between Acme and Target.") },
    { name: "b copy.txt", path: "Deal/b copy.txt", data: Buffer.from("Supply agreement between Acme and Target.") },
  ]);
  assert.deepEqual(b.refused, []);
  const rows = await items(b.batchId);
  assert.deepEqual(
    rows.map((r) => [r.filename, r.status]),
    [
      ["a.txt", "ready"],
      ["b copy.txt", "duplicate"],
      ["b.txt", "ready"],
    ].sort((x, y) => x[0].localeCompare(y[0])),
  );
  const d = await docs(vaultId);
  assert.deepEqual(
    d.map((x) => [x.filename, x.folder]),
    [
      ["a.txt", "Deal/Leases"],
      ["b.txt", "Deal"],
    ],
  );
  const copy = rows.find((r) => r.filename === "b copy.txt");
  assert.equal(copy?.duplicate_of, d.find((x) => x.filename === "b.txt")?.id, "the copy points at the file already there");
  const views = await lib.up.recentBatches(org, owner, vaultId, 1);
  assert.equal(views[0].counts.ready, TWO_FILES);
  assert.equal(views[0].counts.duplicate, 1);
});

test("files that cannot be uploaded are refused with a reason", opts, async () => {
  const vaultId = await newVault("Refusals");
  const b = await lib.up.createBatch(org, owner, vaultId, null, [
    { name: "tool.exe", size: SMALL },
    { name: "empty.pdf", size: 0 },
    { name: "huge.pdf", size: TOO_BIG * MB },
    { name: "fine.pdf", size: SMALL },
  ]);
  assert.equal(b.items.length, 1);
  assert.deepEqual(
    b.refused.map((r) => r.filename),
    ["tool.exe", "empty.pdf", "huge.pdf"],
  );
  assert.ok(b.refused[THIRD_REFUSED].error.includes("200 MB"));
  assert.equal(b.items[0].filename, "fine.pdf");
});

test("a zip of emails unpacks into folders, with each attachment linked to its email", opts, async () => {
  const vaultId = await newVault("Data room");
  const msg = fs.readFileSync(path.join(process.cwd(), "tests/fixtures/outlook-with-attachment.msg"));
  const zip = await makeZip({
    "Room/Contracts/supply.txt": "Supply agreement. Either party may terminate on 60 days notice.",
    "Room/Email/offer.eml": eml("Offer letter", "Please see the attached terms.", { name: "terms.txt", text: "The price is $5 million." }),
    "Room/Email/outlook.msg": msg,
    "Room/tool.exe": "MZ",
    "__MACOSX/Room/._supply.txt": "junk",
  });
  const b = await upload(vaultId, [{ name: "Project Falcon.zip", data: zip }]);
  const rows = await items(b.batchId);
  assert.equal(rows.find((r) => r.kind === "zip")?.status, "expanded");
  const byName = new Map(rows.map((r) => [r.filename, r]));
  assert.equal(byName.get("tool.exe")?.status, "failed");
  assert.ok(byName.get("tool.exe")?.error?.includes("Unsupported"));
  assert.ok(!byName.has("._supply.txt"), "Mac junk files are skipped");
  ["supply.txt", "offer.eml", "outlook.msg", "terms.txt", "A.txt"].forEach((n) => assert.equal(byName.get(n)?.status, "ready", n));

  const d = await docs(vaultId);
  const find = (n: string) => d.find((x) => x.filename === n);
  assert.equal(find("supply.txt")?.folder, "Project Falcon/Room/Contracts");
  assert.equal(find("offer.eml")?.doc_type, "Email");
  assert.equal(find("terms.txt")?.parent_id, find("offer.eml")?.id, "the attachment links to its email");
  assert.equal(find("A.txt")?.parent_id, find("outlook.msg")?.id, "Outlook attachments link too");
  assert.equal(find("terms.txt")?.folder, "Project Falcon/Room/Email", "attachments sit next to their email");
  const pages = await lib.db.withOrg(org, (db) => lib.vaults.getDocumentPages(db, find("offer.eml")?.id ?? ""));
  assert.ok(pages[0].includes("Subject: Offer letter") && pages[0].includes("From: Ann Seller") && pages[0].includes("Attachments: terms.txt"));
  assert.ok(pages[0].includes("Please see the attached terms."));
  assert.equal(fs.existsSync(path.join(storageDir, lib.up.uploadKey(org, rows[0].id))), false, "the zip itself is removed once unpacked");
});

test("near copies are flagged and different files are not", opts, async () => {
  const vaultId = await newVault("Near copies");
  const base = words("term", WORDS_IN_TEXT);
  await upload(vaultId, [{ name: "v1.txt", data: Buffer.from(base) }]);
  await upload(vaultId, [{ name: "v2.txt", data: Buffer.from(base.replace("word7 ", "word7x ")) }]);
  await upload(vaultId, [{ name: "other.txt", data: Buffer.from(words("lease", WORDS_IN_TEXT)) }]);
  const d = await docs(vaultId);
  const v1 = d.find((x) => x.filename === "v1.txt");
  assert.equal(d.find((x) => x.filename === "v2.txt")?.duplicate_of, v1?.id);
  assert.equal(d.find((x) => x.filename === "other.txt")?.duplicate_of, null);
});

test("copies read at the same moment are still caught", opts, async () => {
  const vaultId = await newVault("Same moment");
  const base = words("deal", WORDS_IN_TEXT);
  const b = await lib.up.createBatch(org, owner, vaultId, null, [
    { name: "a.txt", size: base.length },
    { name: "a copy.txt", size: base.length },
    { name: "a edited.txt", size: base.length + 1 },
  ]);
  const bodies = [base, base, base.replace("word7 ", "word7x ")];
  await Promise.all(
    b.items.map(async (t) => {
      await lib.up.receiveData(org, owner, t.id, stream(Buffer.from(bodies[t.index ?? 0])));
      await lib.up.markSent(org, owner, t.id);
    }),
  );
  await Promise.all(Array.from({ length: THREE }, () => lib.jobs.drainJobs()));
  const rows = await items(b.batchId);
  assert.equal(rows.filter((r) => r.status === "duplicate").length, 1, "one exact copy is skipped");
  const d = await docs(vaultId);
  assert.equal(d.length, TWO_FILES);
  assert.equal(d.filter((x) => x.duplicate_of).length, 1, "the edited copy is flagged as near");
});

test("failed files can be retried without leaving a second copy", opts, async () => {
  const vaultId = await newVault("Retries");
  const b = await upload(vaultId, [{ name: "broken.pdf", data: Buffer.from("this is not really a pdf") }]);
  const [row] = await items(b.batchId);
  assert.equal(row.status, "failed");
  assert.ok(row.error?.includes("Could not read"));
  assert.equal(await lib.up.retryItem(org, owner, row.id), null);
  assert.equal((await items(b.batchId))[0].status, "uploaded");
  await lib.jobs.drainJobs();
  assert.equal((await items(b.batchId))[0].status, "failed");
  assert.equal((await docs(vaultId)).length, 1, "the failed document from the first try was removed");

  // A file the browser never finished sending gets a new place to send it.
  const fresh = await lib.up.createBatch(org, owner, vaultId, null, [{ name: "late.txt", size: TINY }]);
  const target = await lib.up.retryItem(org, owner, fresh.items[0].id);
  assert.ok(target?.url.endsWith(`/api/uploads/items/${fresh.items[0].id}/data`));
  await assert.rejects(() => lib.up.markSent(org, owner, fresh.items[0].id), says("did not arrive"));
});

test("another firm cannot send, finish or retry someone else's upload", opts, async () => {
  const vaultId = await newVault("Private room");
  const b = await lib.up.createBatch(org, owner, vaultId, null, [{ name: "x.txt", size: THREE }]);
  const id = b.items[0].id;
  const notFound = (e: { status?: number }) => e.status === NOT_FOUND;
  await assert.rejects(() => lib.up.receiveData(otherOrg, outsider, id, stream(Buffer.from("abc"))), notFound);
  await assert.rejects(() => lib.up.markSent(otherOrg, outsider, id), notFound);
  await assert.rejects(() => lib.up.retryItem(otherOrg, outsider, id), notFound);
  assert.deepEqual(await lib.up.recentBatches(otherOrg, outsider, vaultId, 1), []);
});

test("the job queue is fair: a firm with many running jobs waits behind another firm's one job", opts, async () => {
  const ran: string[] = [];
  lib.jobs.registerJob("fair-test", { run: async (job) => void ran.push(job.org_id ?? "") });
  await lib.db.query(
    `INSERT INTO jobs (org_id, kind, payload, status, locked_at, run_after)
     SELECT $1, 'fair-test', '{}', 'running', now(), now() - interval '1 hour' FROM generate_series(1, $2)`,
    [org, RUNNING_A],
  );
  await lib.db.query("INSERT INTO jobs (org_id, kind, payload, run_after) SELECT $1, 'fair-test', '{}', now() - interval '1 hour' FROM generate_series(1, $2)", [org, QUEUED_A]);
  await lib.db.query("INSERT INTO jobs (org_id, kind, payload, run_after) VALUES ($1, 'fair-test', '{}', now())", [otherOrg]);
  await lib.jobs.drainJobs(1);
  assert.deepEqual(ran, [otherOrg], "the other firm's newer job ran first");
  await lib.db.query("DELETE FROM jobs WHERE kind = 'fair-test'");
});

test("search filters by folder, file type and date", opts, async () => {
  const vaultId = await newVault("Filters");
  await upload(vaultId, [
    { name: "lease.txt", path: "Leases/lease.txt", data: Buffer.from("The tenant may terminate the lease early.") },
    { name: "note.eml", data: eml("Early end", "We want to terminate early.", { name: "x.txt", text: "attachment text" }) },
    { name: "plain.md", data: Buffer.from("Nothing here says terminate. Well, now it does.") },
  ]);
  const search = (f: import("../lib/vaults").SearchFilters) =>
    lib.db.withOrg(org, async (db) => (await lib.vaults.searchChunks(db, vaultId, "terminate", HITS, f)).map((h) => h.filename).sort());
  assert.deepEqual(await search({}), ["lease.txt", "note.eml", "plain.md"]);
  assert.deepEqual(await search({ folder: "Leases" }), ["lease.txt"]);
  assert.deepEqual(await search({ fileType: "eml" }), ["note.eml"]);
  assert.deepEqual(await search({ fileType: "Email" }), ["note.eml"]);
  assert.deepEqual(await search({ fileType: ".md" }), ["plain.md"]);
  await lib.db.withOrg(org, (db) => db.query("UPDATE documents SET created_at = '2020-01-15' WHERE vault_id = $1 AND filename = 'plain.md'", [vaultId]));
  assert.deepEqual(await search({ before: "2020-01-15" }), ["plain.md"]);
  assert.deepEqual(await search({ after: "2020-01-16" }), ["lease.txt", "note.eml"]);
});

test("with embeddings on, meaning search finds passages word search misses, and answers keep their pages", opts, async () => {
  if (!(await lib.embed.vectorColumn())) return;
  process.env.VOYAGE_API_KEY = "test-voyage";
  try {
    const vaultId = await newVault("Vectors");
    await upload(vaultId, [
      { name: "ending.txt", data: Buffer.from("Either party may terminate this agreement on thirty days notice.") },
      { name: "price.txt", data: Buffer.from("The price is payable within thirty days of invoice.") },
    ]);
    const missing = await lib.db.withOrg(org, async (db) =>
      (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM chunks WHERE vault_id = $1 AND embedding IS NULL", [vaultId])).rows[0].n,
    );
    assert.equal(missing, 0, "every chunk has an embedding");
    assert.ok(embedCalls.includes("document"));
    const words = await lib.db.withOrg(org, (db) => lib.vaults.searchChunks(db, vaultId, "cancel", HITS, {}));
    assert.ok(words.some((h) => h.filename === "ending.txt"), "'cancel' finds the passage that says 'terminate'");
    assert.equal(words[0].filename, "ending.txt");
    assert.equal(words[0].page_no, 1);
    assert.ok(embedCalls.includes("query"));
  } finally {
    delete process.env.VOYAGE_API_KEY;
  }
});

test(`word search over ${BIG_TABLE.toLocaleString("en-US")} passages answers in under a second`, opts, async () => {
  const vaultId = await newVault("Big room");
  await lib.db.withOrg(org, async (db) => {
    const d = await db.query<{ id: string }>(
      "INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, 'big.txt', 'text/plain', 1, '', 'ready') RETURNING id",
      [org, vaultId],
    );
    // Passages made of common contract words, with one rare phrase in a single passage.
    await db.query(
      `INSERT INTO chunks (org_id, vault_id, document_id, page_no, seq, text)
       SELECT $1, $2, $3, g / 10 + 1, g,
              (ARRAY['agreement','party','notice','payment','term','lease','assign','consent','liability','law'])[1 + g % 10] || ' ' ||
              (ARRAY['shall','may','must','will','can'])[1 + g % 5] || ' be given in writing within ' || (g % 90) || ' days of the closing date'
              || CASE WHEN g = 77777 THEN ' subject to the zebra clause' ELSE '' END
         FROM generate_series(1, $4) g`,
      [org, vaultId, d.rows[0].id, BIG_TABLE],
    );
  });
  await lib.db.query("ANALYZE chunks");
  // Other test files run at the same time, so time the best of a few warm runs.
  const once = async (q: string) => {
    const start = Date.now();
    const hits = await lib.db.withOrg(org, (db) => lib.vaults.searchChunks(db, vaultId, q, HITS, {}));
    return { hits, ms: Date.now() - start };
  };
  const timed = async (q: string) => {
    await once(q);
    const runs = await Array.from({ length: TIMED_RUNS }).reduce<Promise<{ hits: Awaited<ReturnType<typeof once>>["hits"]; ms: number }[]>>(
      async (prev) => [...(await prev), await once(q)],
      Promise.resolve([]),
    );
    return runs.reduce((best, r) => (r.ms < best.ms ? r : best));
  };
  const rare = await timed("zebra clause");
  assert.ok(rare.hits[0]?.text.includes("zebra"), "the one passage with the rare words comes first");
  const common = await timed("notice payment liability consent");
  assert.equal(common.hits.length, HITS);
  // CI runs every test file at once on a small machine, so its clock says little about speed.
  if (process.env.CI) return;
  assert.ok(rare.ms < ONE_SECOND, `rare words took ${rare.ms} ms`);
  assert.ok(common.ms < ONE_SECOND, `common words took ${common.ms} ms`);
});

test("history filters by Vault, matter, date and number of files", opts, async () => {
  const vaultA = await newVault("History A");
  const vaultB = await newVault("History B");
  const [docA, docB] = await lib.db.withOrg(org, async (db) => {
    const ins = (v: string, n: string) =>
      db.query<{ id: string }>("INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, $3, 'text/plain', 1, '', 'ready') RETURNING id", [org, v, n]);
    return [(await ins(vaultA, "one.txt")).rows[0].id, (await ins(vaultA, "two.txt")).rows[0].id];
  });
  const matter = await lib.db.withOrg(org, async (db) => (await db.query<{ id: string }>("INSERT INTO matters (org_id, name, created_by) VALUES ($1, 'Falcon deal', $2) RETURNING id", [org, owner])).rows[0].id);
  const chat = (title: string, vault: string | null, matterId: string | null, when: string, cited: string[]) =>
    lib.db.withOrg(org, async (db) => {
      const c = await db.query<{ id: string }>("INSERT INTO chats (org_id, user_id, vault_id, matter_id, title, updated_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id", [org, owner, vault, matterId, title, when]);
      const sources = cited.map((documentId, i) => ({ n: i + 1, documentId, vaultId: vault, filename: "f", page: 1, text: "t" }));
      await db.query("INSERT INTO messages (org_id, chat_id, role, content, sources) VALUES ($1, $2, 'assistant', 'x', $3)", [org, c.rows[0].id, JSON.stringify(sources)]);
      return c.rows[0].id;
    });
  await chat("Hist none", null, null, "2026-01-05", []);
  await chat("Hist one", vaultA, matter, "2026-02-10", [docA]);
  await chat("Hist two", vaultA, matter, "2026-03-20", [docA, docB, docA]);
  await chat("Hist other", vaultB, null, "2026-03-25", []);
  const titles = async (sp: Record<string, string>) =>
    (await lib.history.listHistory(org, owner, lib.history.readFilters({ q: "Hist", ...sp }))).map((r) => r.title).sort();
  assert.deepEqual(await titles({}), ["Hist none", "Hist one", "Hist other", "Hist two"]);
  assert.deepEqual(await titles({ vault: vaultA }), ["Hist one", "Hist two"]);
  assert.deepEqual(await titles({ matter }), ["Hist one", "Hist two"]);
  assert.deepEqual(await titles({ from: "2026-03-01" }), ["Hist other", "Hist two"]);
  assert.deepEqual(await titles({ to: "2026-02-10" }), ["Hist none", "Hist one"]);
  assert.deepEqual(await titles({ files: "none" }), ["Hist none", "Hist other"]);
  assert.deepEqual(await titles({ files: "one" }), ["Hist one"]);
  assert.deepEqual(await titles({ files: "few" }), ["Hist two"], "a file cited twice counts once");
  assert.deepEqual(await titles({ files: "nonsense", from: "not a date" }), ["Hist none", "Hist one", "Hist other", "Hist two"], "bad values are ignored");
  const rows = await lib.history.listHistory(org, owner, lib.history.readFilters({ q: "Hist two" }));
  assert.equal(rows[0].files, TWO_FILES);
  assert.equal(rows[0].matter, "Falcon deal");
  assert.deepEqual(await lib.history.listHistory(otherOrg, outsider, lib.history.readFilters({ q: "Hist" })), []);
});
