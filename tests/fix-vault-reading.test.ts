// Reading files: Word notes and comments, text encodings, scanned pages inside a typed PDF,
// quotes that start alike, and the small rules around names, versions and unsent files.
import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { compareNote } from "../lib/compare";
import { findInPages } from "../lib/highlight";
import { pageList, scanNote, scannedPages } from "../lib/ocr";
import { cutPages, decodeText, readFile } from "../lib/parse-file";
import { findQuoteIn, findWhole } from "../lib/pdf-find";
import { matchSql, searchWords } from "../lib/search-words";
import { isLost } from "../lib/upload-rows";
import { safeName } from "../lib/zip-names";
import { pdfWith } from "./helpers/pdf";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const PDF = "application/pdf";
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const p = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;

async function wordFile(broken = false): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file("_rels/.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`);
  const kinds = ["footnotes", "endnotes", "header", "footer", "comments"];
  const files = broken ? "" : kinds.map((k, i) => `<Relationship Id="r${i}" Type="${REL}/${k}" Target="${k}.xml"/>`).join("");
  zip.file("word/_rels/document.xml.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${files}</Relationships>`);
  zip.file("word/document.xml", `<w:document ${W}><w:body>${p("The fee is capped.")}<w:p><w:r><w:footnoteReference w:id="7"/></w:r><w:r><w:footnoteReference w:id="3"/></w:r><w:r><w:endnoteReference w:id="2"/></w:r></w:p></w:body></w:document>`);
  zip.file("word/footnotes.xml", `<w:footnotes ${W}><w:footnote w:type="separator" w:id="-1">${p("")}</w:footnote><w:footnote w:id="3">${p("Second note.")}</w:footnote><w:footnote w:id="7">${p("Fraud is not capped.")}</w:footnote></w:footnotes>`);
  zip.file("word/endnotes.xml", `<w:endnotes ${W}><w:endnote w:id="2">${p("See Schedule 4.")}</w:endnote></w:endnotes>`);
  zip.file("word/header.xml", `<w:hdr ${W}>${p("Draft 3, privileged")}</w:hdr>`);
  zip.file("word/footer.xml", `<w:ftr ${W}>${p("Acme and Birch")}</w:ftr>`);
  zip.file("word/comments.xml", `<w:comments ${W}><w:comment w:id="0" w:author="Dana">${p("Client wants 2x.")}</w:comment></w:comments>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

test("a Word file's footnotes, endnotes, headers, footers and comments are read, each with its label", async () => {
  const text = (await readFile(await wordFile(), DOCX)).join("\n");
  assert.ok(text.startsWith("The fee is capped."));
  assert.ok(text.includes("Footnote 1: Fraud is not capped.\nFootnote 2: Second note."), "numbered as Word shows them");
  ["Endnote 1: See Schedule 4.", "Page headers\nDraft 3, privileged", "Page footers\nAcme and Birch", "Comment by Dana: Client wants 2x."].forEach((t) => assert.ok(text.includes(t), t));
});

test("a Word file with nothing outside its main text stays as it was", async () => {
  assert.equal((await readFile(await wordFile(true), DOCX)).length, 1);
});

test("text files saved as UTF-16 or in the older Windows encoding read right", () => {
  const words = "Le loyer résilié “vaut” 10 €";
  const swap = (b: Buffer) => Buffer.from(b).swap16();
  const wide = Buffer.from(words, "utf16le");
  assert.equal(decodeText(Buffer.concat([Buffer.from([0xff, 0xfe]), wide])), words);
  assert.equal(decodeText(Buffer.concat([Buffer.from([0xfe, 0xff]), swap(wide)])), words);
  assert.equal(decodeText(wide), words, "without a mark at the start");
  assert.equal(decodeText(swap(wide)), words);
  assert.equal(decodeText(Buffer.from([0x72, 0xe9, 0x73, 0x69, 0x6c, 0x69, 0xe9, 0x20, 0x93, 0x80, 0x94])), "résilié “€”");
  assert.equal(decodeText(Buffer.from(words)), words);
  assert.equal(decodeText(Buffer.concat([Buffer.from(words), Buffer.from([0xff])])), `${words}\ufffd`, "one damaged byte leaves the rest alone");
  assert.equal(decodeText(Buffer.alloc(0)), "");
});

test("scanned pages are found one by one, also in a PDF that is mostly typed", () => {
  const typed = "This lease is made between Landlord and Tenant on March 1.";
  assert.deepEqual(scannedPages(PDF, [typed, "", " ", typed, "Bates 12"]), [2, 3, 5]);
  assert.deepEqual(scannedPages(PDF, [typed, typed]), []);
  assert.deepEqual(scannedPages("text/plain", [""]), []);
  assert.equal(pageList([2, 3, 4, 7, 9]), "pages 2-4, 7 and 9");
  assert.equal(pageList([4]), "page 4");
  assert.equal(pageList(Array.from({ length: 20 }, (_, i) => i * 2 + 1)).includes("and 8 more"), true);
  assert.match(scanNote([2, 3], 5, false) ?? "", /pages 2-3.*Anthropic API key/);
  assert.equal(scanNote([], 5, true), null);
});

test("a part of a PDF holds only the pages asked for", async () => {
  const part = await cutPages(pdfWith(["Page one", "Page two", "Page three", "Page four"]), [2, 4]);
  assert.deepEqual(await readFile(part, PDF), ["Page two", "Page four"]);
});

test("the whole quote is looked for before its start, because clauses can start alike", () => {
  const quote = "The Seller shall indemnify the Buyer against all losses from product claims";
  const other = ["The Seller shall indemnify the Buyer against all losses from tax claims"];
  assert.equal(findWhole(other, quote), null);
  assert.ok(findQuoteIn(other, quote), "the start is still there as a last resort");
  assert.ok(findWhole([quote], quote));
});

test("the Text view finds a quote on another page, and says when only its start was found", () => {
  const start = "The Seller shall indemnify the Buyer against all losses and costs that come from";
  const pages = [`${start} tax claims.`, "Nothing here.", `${start} product claims.`];
  const hit = findInPages(pages, `${start} product claims.`, 1);
  assert.deepEqual([hit?.page, hit?.whole], [3, true]);
  const part = findInPages(pages, `${start} late delivery.`, 2);
  assert.deepEqual([part?.page, part?.whole], [1, false]);
  assert.equal(findInPages(pages, "The Buyer may assign", 1), null);
  assert.equal(findInPages(pages, "", 1), null);
});

test("search words keep their accents and alphabets, and writing without spaces is matched in pairs", () => {
  assert.equal(searchWords("La résiliation?").query, "'la' | 'résiliation'");
  assert.equal(searchWords("Договор аренды").query, "'договор' | 'аренды'");
  assert.deepEqual(searchWords("合同解除"), { query: "", pairs: ["合同", "同解", "解除"] });
  assert.deepEqual(searchWords("a ?! '"), { query: "", pairs: [] });
  assert.ok(!matchSql(searchWords("rent"), "$2", "$5").where.includes("strpos"), "plain words use the index");
});

test("long file names keep their ending", () => {
  const long = safeName(`${"a".repeat(200)}.pdf`);
  assert.equal(long.length, 120);
  assert.ok(long.endsWith("a.pdf"));
  assert.equal(safeName("b".repeat(200)).length, 120);
  assert.equal(safeName("lease.pdf"), "lease.pdf");
});

test("comparing versions says when there is no text, or when only part was compared", () => {
  const base = { from: 1, to: 2, blankA: false, blankB: false, same: true, cut: false };
  assert.match(compareNote({ ...base, blankA: true, blankB: true }), /no text to compare/);
  assert.match(compareNote({ ...base, blankB: true, same: false }), /no text in v2/);
  assert.match(compareNote({ ...base, cut: true }), /wasn't checked/);
  assert.match(compareNote(base), /same text/);
  assert.equal(compareNote({ ...base, same: false }), "");
});

test("a waiting file is lost when this page no longer has it, unless the server is unpacking it", () => {
  const item = { id: "a", status: "waiting", inside: false };
  assert.equal(isLost(item, () => false), true);
  assert.equal(isLost(item, () => true), false);
  assert.equal(isLost({ ...item, inside: true }, () => false), false);
  assert.equal(isLost({ ...item, status: "processing" }, () => false), false);
});
