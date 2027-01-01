// Checks Word export and tracked-change redlines. No database needed.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { markdownToDocx } from "../lib/docx";
import { applyRedline, docxParagraphs, planRedline } from "../lib/redline";

const DRAFT = `# Mutual NDA

1. **Term.** This Agreement lasts for two (2) years from the Effective Date.
2. **Payment.** Buyer shall pay all invoices within net 30 days of receipt.

- Notices go to the addresses above [1].`;

async function part(file: Buffer, path: string): Promise<string> {
  const zip = await JSZip.loadAsync(file);
  return (await zip.file(path)?.async("string")) ?? "";
}

const documentXml = (file: Buffer) => part(file, "word/document.xml");
const deleted = (text: string) => `<w:delText xml:space="preserve">${text}</w:delText>`;
const inserted = (text: string) => `<w:t xml:space="preserve">${text}</w:t></w:r></w:ins>`;

test("Markdown becomes a Word file with the same text", async () => {
  const file = await markdownToDocx(DRAFT, "Mutual NDA", new Set([1]));
  const paras = await docxParagraphs(file);
  assert.ok(paras.includes("Mutual NDA"));
  assert.ok(paras.some((p) => p.includes("Buyer shall pay all invoices within net 30 days of receipt.")));
  // Citation marks are dropped from Word output.
  assert.ok(!paras.some((p) => p.includes("[1]")));
  // Bold markers become formatting, not stars.
  assert.ok(!paras.some((p) => p.includes("**")));
});

test("A redline marks only the words that change, with a comment", async () => {
  const file = await markdownToDocx(DRAFT, "Mutual NDA");
  const { file: out, applied } = await applyRedline(file, [
    { find: "within net 30 days of receipt", replace: "within net 45 days of receipt", reason: "Match our standard terms." },
    { find: "text that is not there", replace: "x", reason: "Should not apply." },
  ]);
  assert.deepEqual(applied, [true, false]);
  const xml = await documentXml(out);
  assert.ok(xml.includes('w:author="Whitlock"'));
  assert.ok(xml.includes(deleted("30")));
  assert.ok(xml.includes(inserted("45")));
  assert.ok(xml.includes("<w:commentRangeStart w:id="));
  assert.ok((await part(out, "word/comments.xml")).includes("Match our standard terms."));
  assert.ok((await part(out, "word/_rels/document.xml.rels")).includes("comments.xml"));
  assert.ok((await part(out, "[Content_Types].xml")).includes("/word/comments.xml"));
});

test("An edit across two runs with different formatting still applies", async () => {
  const file = await markdownToDocx("**Term.** This Agreement lasts for two (2) years.", "T");
  const { applied, file: out } = await applyRedline(file, [{ find: "Term. This Agreement", replace: "Term. The Agreement", reason: "Style." }]);
  assert.deepEqual(applied, [true]);
  const xml = await documentXml(out);
  assert.ok(xml.includes(deleted("This")));
  assert.ok(xml.includes(inserted("The")));
});

test("Pure deletion and pure insertion both work", async () => {
  const file = await markdownToDocx("Buyer shall pay promptly all invoices.", "T");
  const del = await applyRedline(file, [{ find: "pay promptly all", replace: "pay all", reason: "Vague." }]);
  assert.deepEqual(del.applied, [true]);
  const delXml = await documentXml(del.file);
  assert.ok(delXml.includes(deleted("promptly ")));
  assert.ok(!delXml.includes("<w:ins "));
  const ins = await applyRedline(file, [{ find: "all invoices", replace: "all undisputed invoices", reason: "Protect disputes." }]);
  assert.deepEqual(ins.applied, [true]);
  const insXml = await documentXml(ins.file);
  assert.ok(insXml.includes(inserted("undisputed ")));
  assert.ok(!insXml.includes("<w:del "));
});

test("Several edits in one paragraph all apply", async () => {
  const file = await markdownToDocx("Buyer shall pay all invoices within net 30 days.", "T");
  const r = await applyRedline(file, [
    { find: "Buyer shall pay", replace: "Buyer will pay", reason: "Plain English." },
    { find: "net 30 days", replace: "net 45 days", reason: "Terms." },
  ]);
  assert.deepEqual(r.applied, [true, true]);
  const xml = await documentXml(r.file);
  assert.ok(xml.includes(deleted("shall")) && xml.includes(deleted("30")));
});

test("Demo plan proposes an edit that is found in the text", async () => {
  const paras = await docxParagraphs(await markdownToDocx(DRAFT, "T"));
  const plan = await planRedline("Make it plain English", "nda.docx", paras);
  assert.equal(plan.length, 1);
  assert.ok(plan[0].found);
  assert.ok(plan[0].replace.includes("will"));
});
