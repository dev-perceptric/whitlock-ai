// Everyday file work: renaming, downloading several files as one zip, reading Excel,
// PowerPoint and filled-in PDF forms, and scans that arrive as a new version.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { buildXlsx } from "../lib/xlsx";
import { extractPages, detectType } from "../lib/parse";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;
process.env.STORAGE_DIR = mkdtempSync(path.join(tmpdir(), "wl-files-"));

const [org, owner, outsider] = [randomUUID(), randomUUID(), randomUUID()];
const VAULT = randomUUID();
let files: typeof import("../lib/file-tools");
let dbx: typeof import("../lib/db");
const docs: Record<string, string> = {};

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  [files, dbx] = await Promise.all([import("../lib/file-tools"), import("../lib/db")]);
  const { putFile } = await import("../lib/storage");
  await dbx.query("INSERT INTO organizations (id, name) VALUES ($1, 'Files firm')", [org]);
  await dbx.query("INSERT INTO users (id, email, name, password_hash) SELECT id, id::text || '@example.com', 'P', 'x' FROM unnest($1::uuid[]) id", [[owner, outsider]]);
  await dbx.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member')", [org, owner, outsider]);
  await dbx.withOrg(org, async (db) => {
    await db.query("INSERT INTO vaults (id, org_id, name, created_by, visibility) VALUES ($1, $2, 'Deal', $3, 'private')", [VAULT, org, owner]);
    for (const [k, name] of [["a", "Lease.txt"], ["b", "Lease.txt"], ["c", "Notes.txt"]]) {
      const r = await db.query<{ id: string }>("INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status, page_count) VALUES ($1, $2, $3, 'text/plain', 5, $4, 'ready', 1) RETURNING id", [org, VAULT, name, `${org}/${k}`]);
      docs[k] = r.rows[0].id;
      await putFile(`${org}/${k}`, Buffer.from(`text ${k}`));
    }
    docs.folder = (await db.query<{ id: string }>("INSERT INTO folders (org_id, vault_id, name) VALUES ($1, $2, 'Old') RETURNING id", [org, VAULT])).rows[0].id;
  });
});
after(async () => {
  if (url) await dbx.query("DELETE FROM organizations WHERE id = $1", [org]);
});

test("renaming keeps the file's extension, because it says how to open the file", opts, async () => {
  assert.equal(await files.renameDocument(org, owner, docs.c, "Meeting notes"), "Meeting notes.txt");
  assert.equal(await files.renameDocument(org, owner, docs.c, "Meeting notes.TXT"), "Meeting notes.txt");
  assert.equal(await files.renameDocument(org, owner, docs.c, "Q3 v1.2"), "Q3 v1.2.txt");
  await assert.rejects(files.renameDocument(org, owner, docs.c, "  .txt"), /name/i);
  assert.equal(await files.renameFolder(org, owner, docs.folder, " New   name "), "New name");
});

test("people who cannot see a Vault cannot rename or zip its files", opts, async () => {
  await assert.rejects(files.renameDocument(org, outsider, docs.a, "x"), /not found/i);
  await assert.rejects(files.renameFolder(org, outsider, docs.folder, "x"), /not found/i);
  await assert.rejects(files.zipDocuments(org, outsider, [docs.a]), /not found/i);
});

test("a zip holds every picked file, and files with the same name both survive", opts, async () => {
  const zip = await JSZip.loadAsync(await files.zipDocuments(org, owner, [docs.a, docs.b, docs.a]));
  assert.deepEqual(Object.keys(zip.files).sort(), ["Lease (2).txt", "Lease.txt"]);
  assert.deepEqual((await Promise.all(Object.values(zip.files).map((f) => f.async("text")))).sort(), ["text a", "text b"]);
  await assert.rejects(files.zipDocuments(org, owner, []), /pick/i);
});

test("each scanned version is read in its own job, from the new file", opts, async () => {
  const { uploadVersion } = await import("../lib/versions");
  const storage = await import("../lib/storage");
  const blank = (n: number) => {
    const objs = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", `<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 ${n}]>>`];
    return new File([`${objs.reduce((t, o, i) => `${t}${i + 1} 0 obj${o}endobj\n`, "%PDF-1.7\n")}trailer<</Root 1 0 R/Size 4>>\n%%EOF`], "scan.pdf");
  };
  await dbx.query("DELETE FROM jobs WHERE org_id = $1", [org]);
  process.env.ANTHROPIC_API_KEY = "test-key-never-sent";
  try {
    for (const n of [301, 302]) {
      await uploadVersion(org, owner, docs.b, blank(n));
      const state = await dbx.withOrg(org, async (db) => (await db.query<{ status: string; storage_key: string }>("SELECT status, storage_key FROM documents WHERE id = $1", [docs.b])).rows[0]);
      assert.equal(state.status, "processing");
      assert.match((await storage.getFile(state.storage_key)).toString(), new RegExp(`300 ${n}`));
      const jobs = await dbx.query("UPDATE jobs SET status = 'done', unique_key = NULL WHERE org_id = $1 AND kind = 'ocr' AND status = 'queued' RETURNING id", [org]);
      assert.equal(jobs.length, 1, `version with height ${n} has its own job`);
      await dbx.withOrg(org, (db) => db.query("UPDATE documents SET status = 'ready' WHERE id = $1", [docs.b]));
    }
  } finally {
    delete process.env.ANTHROPIC_API_KEY;
  }
});

test("an Excel file is read sheet by sheet, with cell places", async () => {
  const type = detectType("Prices.xlsx");
  assert.ok(type);
  const pages = await extractPages(await buildXlsx([{ name: "Rent", rows: [["Unit", "Rent"], ["1A & B", 1200]], widths: [] }, { name: "Empty", rows: [[]], widths: [] }]), type);
  assert.equal(pages.length, 1);
  assert.match(pages[0], /Sheet: Rent/);
  assert.match(pages[0], /Row 2: 1A & B \| 1200/);
});

test("Excel dates are read as dates, and shared text is looked up", async () => {
  const zip = new JSZip();
  zip.file("xl/workbook.xml", '<workbook xmlns:r="r"><sheets><sheet name="Dates" sheetId="1" r:id="rId1"/><sheet name="Secret" state="hidden" sheetId="2" r:id="rId2"/></sheets></workbook>');
  zip.file("xl/_rels/workbook.xml.rels", '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>');
  zip.file("xl/styles.xml", '<styleSheet><numFmts><numFmt numFmtId="170" formatCode="dd/mm/yyyy"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="170"/></cellXfs></styleSheet>');
  zip.file("xl/sharedStrings.xml", "<sst><si><t>Closing</t></si><si><r><t>Two </t></r><r><t>parts</t></r></si></sst>");
  zip.file("xl/worksheets/sheet1.xml", '<worksheet><sheetData><row r="3"><c r="A3" t="s"><v>0</v></c><c r="B3" s="1"><v>45366</v></c><c r="D3" s="2"><v>45366</v></c><c r="E3" t="b"><v>1</v></c></row></sheetData></worksheet>');
  zip.file("xl/worksheets/sheet2.xml", '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>1</v></c></row></sheetData></worksheet>');
  const pages = await extractPages(await zip.generateAsync({ type: "nodebuffer" }), detectType("x.xlsx")!);
  assert.match(pages[0], /Row 3: Closing \| 2024-03-15 \|  \| 2024-03-15 \| TRUE/);
  assert.match(pages[1], /Sheet: Secret \(hidden\)\nRow 1: Two parts/);
});

test("a PowerPoint file has one page per slide, in slide order, with its notes", async () => {
  const zip = new JSZip();
  const slide = (t: string) => `<p:sld xmlns:p="p" xmlns:a="a"><a:p><a:r><a:t>${t}</a:t></a:r></a:p><a:p><a:r><a:t>Second</a:t></a:r><a:r><a:t> line</a:t></a:r></a:p></p:sld>`;
  zip.file("ppt/presentation.xml", '<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId id="1" r:id="rId9"/><p:sldId id="2" r:id="rId3"/></p:sldIdLst></p:presentation>');
  zip.file("ppt/_rels/presentation.xml.rels", '<Relationships><Relationship Id="rId3" Target="slides/slide1.xml"/><Relationship Id="rId9" Target="slides/slide2.xml"/></Relationships>');
  zip.file("ppt/slides/slide1.xml", slide("Terms &amp; price"));
  zip.file("ppt/slides/slide2.xml", slide("Welcome"));
  zip.file("ppt/slides/_rels/slide2.xml.rels", '<Relationships><Relationship Id="rId1" Type="x/notesSlide" Target="../notesSlides/notesSlide1.xml"/></Relationships>');
  zip.file("ppt/notesSlides/notesSlide1.xml", slide("Say hello"));
  const pages = await extractPages(await zip.generateAsync({ type: "nodebuffer" }), detectType("Deck.pptx")!);
  assert.deepEqual(pages, ["Welcome\nSecond line\n\nSpeaker notes:\nSay hello\nSecond line", "Terms & price\nSecond line"]);
});

test("a PDF form keeps what people typed into it", async () => {
  const page = "<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 300]/Annots[5 0 R]/Resources<<>>>>";
  const field = "<</Type/Annot/Subtype/Widget/FT/Tx/T(Tenant name)/V(Rosa Ortiz)/Rect[10 10 200 30]/P 3 0 R>>";
  const objs = ["<</Type/Catalog/Pages 2 0 R/AcroForm<</Fields[5 0 R]>>>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", page, "null", field];
  const body = objs.reduce((s, o, i) => `${s}${i + 1} 0 obj${o}endobj\n`, "%PDF-1.7\n");
  const pages = await extractPages(Buffer.from(`${body}trailer<</Root 1 0 R/Size 6>>\n%%EOF`), "application/pdf");
  assert.match(pages[0], /Tenant name: Rosa Ortiz/);
});
