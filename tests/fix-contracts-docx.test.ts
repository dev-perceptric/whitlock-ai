// Numbers in brackets in Word files: citation marks go, blanks and amounts stay. No database needed.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { Packer, Document } from "docx";
import JSZip from "jszip";
import { courtDocx } from "../lib/court-docx";
import { EMPTY_COURT } from "../lib/court-paper";
import { markdownBlocks, markdownToDocx, sourceNumbers } from "../lib/docx";
import { docxParagraphs } from "../lib/redline";

const DRAFT = ["# Lease [2]", "Pay within [30] days of notice [1][2].", "The cap is **$[500]** and the term is **[12]** months [3].", "- Deposit: [90] as agreed [1]", "| Rent | [30] days |"].join("\n");

const text = async (file: Buffer) => (await docxParagraphs(file)).filter(Boolean);

test("blanks and amounts in brackets stay in a Word file, and citation marks are dropped", async () => {
  const known = new Set([1, 2, 3, 30]);
  assert.deepEqual(await text(await markdownToDocx(DRAFT, "Lease", known)), ["Lease", "Pay within [30] days of notice.", "The cap is $[500] and the term is [12] months.", "Deposit: [90] as agreed", "Rent\t[30] days"]);
  assert.ok((await text(await markdownToDocx(DRAFT, "Lease"))).includes("Pay within [30] days of notice [1][2]."), "with no sources, nothing is a citation");
});

test("court papers follow the same rule", async () => {
  const all = (await text(await courtDocx("Answer within [30] days [1].", { ...EMPTY_COURT, title: "Motion" }, new Set([1])))).join("\n");
  assert.ok(all.includes("Answer within [30] days."));
});

test("marks that are kept are raised, and nothing else is", async () => {
  const file = await Packer.toBuffer(new Document({ sections: [{ children: markdownBlocks("Hurt on **May 1** [1], out for [1] week.", true, new Set([1])) }] }));
  const xml = (await (await JSZip.loadAsync(file)).file("word/document.xml")?.async("string")) ?? "";
  assert.equal(xml.match(/superscript/g)?.length, 1);
  assert.deepEqual(await text(file), ["Hurt on May 1 [1], out for [1] week."]);
});

test("only whole numbers count as source numbers", () => {
  assert.deepEqual([...sourceNumbers([1, "2", 3.5, 4])], [1, 4]);
  assert.equal(sourceNumbers("x").size, 0);
});
