// Opening, editing and re-reading Word files in a Vault: who may, version conflicts, Word copies, and older files.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contract, TERM } from "./helpers/contract";
import { pdfWith } from "./helpers/pdf";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
process.env.STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "wl-reading-"));
process.env.JOB_WORKER = "off";
delete process.env.S3_BUCKET;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.VOYAGE_API_KEY;

const org = randomUUID();
const other = randomUUID();
const lee = { id: randomUUID(), name: "Lee Park" };
const sam = { id: randomUUID(), name: "Sam Cole" };
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type Lib = {
  db: typeof import("../lib/db");
  reading: typeof import("../lib/reading");
  reread: typeof import("../lib/reread");
  vaults: typeof import("../lib/vaults");
  versions: typeof import("../lib/versions");
  sections: typeof import("../lib/source-sections");
};
let L: Lib;
let vault = "";

const sql = async <T extends Record<string, unknown>>(text: string, args: unknown[]) => (await L.db.withOrg(org, (db) => db.query<T>(text, args))).rows;
const add = async (name: string, data: Buffer, type: string) => {
  const r = await L.vaults.ingestFile(org, lee.id, vault, new File([new Uint8Array(data)], name, { type }));
  assert.ok(r.ok, r.error);
  return r.documentId as string;
};

before(async () => {
  if (!url) return;
  await (await import("../scripts/migrate")).migrate(url);
  L = {
    db: await import("../lib/db"),
    reading: await import("../lib/reading"),
    reread: await import("../lib/reread"),
    vaults: await import("../lib/vaults"),
    versions: await import("../lib/versions"),
    sections: await import("../lib/source-sections"),
  };
  for (const [id, user] of [[org, lee], [other, sam]] as const) {
    await L.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Reading firm')", [id]);
    await L.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, $3, 'x')", [user.id, `${user.id}@example.com`, user.name]);
    await L.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [id, user.id]);
  }
  vault = (await sql<{ id: string }>("INSERT INTO vaults (org_id, name, created_by) VALUES ($1, 'Deals', $2) RETURNING id", [org, lee.id]))[0].id;
});

after(async () => {
  if (!url) return;
  for (const id of [org, other]) await L.db.query("DELETE FROM organizations WHERE id = $1", [id]);
  for (const u of [lee, sam]) await L.db.query("DELETE FROM users WHERE id = $1", [u.id]);
  await L.db.getPool().end();
});

test("a Word file is edited in place, saved as a new version, and a second save on the old one is refused", opts, async () => {
  const id = await add("MSA.docx", await contract(), DOCX);
  const open = await L.reading.readDocument(org, lee.id, id, null);
  assert.deepEqual([open.edit, open.version], ["text", 1]);
  const at = open.blocks.find((b) => b.text === TERM);
  assert.equal(at?.label, "2.2");
  const change = { paragraph: at!.i, was: TERM, text: TERM.replace("thirty (30)", "sixty (60)") };
  assert.deepEqual(await L.reading.saveTyped(org, lee, id, 1, [change], []), { version: 2 });
  await assert.rejects(L.reading.saveTyped(org, lee, id, 1, [change], []), /newer version/);
  const now = await L.reading.readDocument(org, lee.id, id, null);
  assert.ok(now.blocks.some((b) => b.text.includes("sixty (60)")));
  const old = await L.reading.readDocument(org, lee.id, id, 1);
  assert.deepEqual([old.edit, old.blocks.some((b) => b.text === TERM)], [null, true]);
  const pages = (await sql<{ text: string }>("SELECT text FROM document_pages WHERE document_id = $1", [id])).map((p) => p.text).join("\n");
  assert.match(pages, /2\.2 Either party may end this Agreement on sixty/);
});

test("another firm can't open or edit the file", opts, async () => {
  const id = await add("Private.docx", await contract(`<w:p><w:r><w:t>Private terms.</w:t></w:r></w:p>`), DOCX);
  await assert.rejects(L.reading.readDocument(other, sam.id, id, null), /not found/);
  await assert.rejects(L.reading.saveTyped(other, sam, id, 1, [{ paragraph: 0, was: "Private terms.", text: "x" }], []), /not found/);
});

test("a PDF is edited as a Word copy, and the PDF stays as it is", opts, async () => {
  const id = await add("Lease.pdf", pdfWith(["The Tenant shall pay the rent each month."]), "application/pdf");
  assert.equal((await L.reading.readDocument(org, lee.id, id, null)).edit, "copy");
  await assert.rejects(L.reading.saveTyped(org, lee, id, 1, [{ paragraph: 0, was: "x", text: "y" }], []), /Only Word files/);
  const made = await L.reading.makeWordCopy(org, lee.id, id);
  const copy = await L.reading.readDocument(org, lee.id, made.documentId, null);
  assert.equal(copy.edit, "text");
  assert.ok(copy.blocks.some((b) => b.text.includes("pay the rent each month")));
});

test("a cited passage of a Word file names its section", opts, async () => {
  const [doc] = await sql<{ id: string }>("SELECT id FROM documents WHERE filename = 'MSA.docx'", []);
  const source = { n: 1, documentId: doc.id, vaultId: vault, filename: "MSA.docx", page: 1, text: "after insolvency." };
  assert.equal((await L.sections.withSections(org, [source]))[0].section, "2.2(b)");
});

test("files saved before clause numbers were read are read again, and saved quotes keep their place", opts, async () => {
  const id = await add("Old.docx", await contract(`<w:p><w:r><w:t>Start.</w:t></w:r></w:p><w:p><w:pPr><w:numPr><w:ilvl w:val="1"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:lastRenderedPageBreak/><w:t>The cap is two million dollars in total.</w:t></w:r></w:p>`), DOCX);
  assert.equal((await sql<{ read_with: number }>("SELECT read_with FROM documents WHERE id = $1", [id]))[0].read_with, 2);
  await sql("UPDATE documents SET read_with = 1 WHERE id = $1", [id]);
  await sql("UPDATE document_pages SET text = 'The cap is two million dollars in total.' WHERE document_id = $1 AND page_no = 1", [id]);
  await sql("DELETE FROM document_pages WHERE document_id = $1 AND page_no > 1", [id]);
  await sql("INSERT INTO facts (org_id, vault_id, document_id, description, quote, page) VALUES ($1, $2, $3, 'Cap', 'The cap is two million dollars in total.', 1)", [org, vault, id]);
  await L.reread.rereadFirm(org);
  const [doc] = await sql<{ read_with: number; version: number; page_count: number }>("SELECT read_with, version, page_count FROM documents WHERE id = $1", [id]);
  assert.deepEqual(doc, { read_with: 2, version: 1, page_count: 2 });
  const pages = (await sql<{ text: string }>("SELECT text FROM document_pages WHERE document_id = $1 ORDER BY page_no", [id])).map((p) => p.text);
  assert.match(pages[1], /1\.1 The cap/);
  assert.equal((await sql<{ page: number }>("SELECT page FROM facts WHERE document_id = $1", [id]))[0].page, 2);
});
