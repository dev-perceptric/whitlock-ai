// Reading and editing Word files: clause numbers, headings, tables, finding quotes, and typed edits as tracked changes.
// No database needed. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { proofread } from "../lib/proofread";
import { findQuote, findWords } from "../lib/read-find";
import { numberedParts, plannedEdit, readDocx } from "../lib/redline";
import { placeName } from "../lib/sections";
import { settleChanges, trackedChanges } from "../lib/tracked-changes";
import { applyTyped, changesBetween } from "../lib/word-edit";
import { readWord, readWordAll, textBlocks, wordPages } from "../lib/word-text";
import { BODY, contract, pageBreak, plain, TERM } from "./helpers/contract";
import { assertValid } from "./helpers/word-valid";

const ME = "Lee Park";
const settle = async (file: Buffer, accept: boolean) => {
  const { changes } = await trackedChanges(file);
  return (await readWord((await settleChanges(file, changes.map((c) => ({ id: c.id, accept })))).file)).blocks.map((b) => `${b.label} ${b.text}`.trim());
};
const linesOf = async (file: Buffer) => (await readWord(file)).blocks.map((b) => `${b.label} ${b.text}`.trim());

test("the numbers Word writes by itself are read, with the section each paragraph is in", async () => {
  const { blocks } = await readWord(await contract());
  const at = (text: string) => blocks.find((b) => b.text.startsWith(text));
  assert.deepEqual([at("Either party")?.label, at("Either party")?.section], ["2.2", "2.2"]);
  assert.deepEqual([at("after insolvency")?.label, at("after insolvency")?.section], ["(b)", "2.2(b)"]);
  assert.deepEqual(blocks.filter((b) => b.title).map((b) => `${b.label} ${b.title}`.trim()), ["SERVICES AGREEMENT", "1. Services", "2. Term", "3. Fees", "EXHIBIT A"]);
  assert.deepEqual(at("$240,000")?.cell, { table: 0, row: 1, col: 1 });
  const text = wordPages({ blocks, paged: false }).join("\n");
  assert.match(text, /2\.2 Either party may end/);
  assert.match(text, /Platform \| \$240,000/);
});

test("pages follow Word's own page breaks when the file has them", async () => {
  const file = await readWord(await contract(`${plain("First page.")}${pageBreak}`));
  assert.deepEqual([file.paged, file.blocks.map((b) => b.page)], [true, [1, 2]]);
  assert.equal((await readWord(await contract())).paged, false);
});

test("a quote is found with its clause number or without it", async () => {
  const { blocks } = await readWordAll(await contract());
  const text = (q: string) => findQuote(blocks, q, null)?.marks.map((m) => blocks[m.block].text.slice(m.start, m.end));
  const words = TERM.slice(0, -1); // The full stop is not compared.
  assert.deepEqual(text(`2.2 ${TERM}`), [words]);
  assert.deepEqual(text(TERM), [words]);
  assert.deepEqual(text("Platform | $240,000"), ["Platform", "240,000"]);
  assert.equal(findQuote(blocks, "The Buyer may assign this", null), null);
  assert.equal(findWords(blocks, "agreement").length, 3);
});

test("a citation names the section of a Word file and the page of a PDF", () => {
  assert.equal(placeName({ filename: "MSA.docx", page: 3, section: "3.2(a)" }), "Section 3.2(a)");
  assert.equal(placeName({ filename: "MSA.docx", page: 3, section: "Exhibit B, 4" }), "Exhibit B, 4");
  assert.equal(placeName({ filename: "MSA.docx", page: 3 }), "");
  assert.equal(placeName({ filename: "Lease.pdf", page: 3 }), "page 3");
});

test("the AI is told each clause's number, and an edit that repeats the number still lands", async () => {
  const { paragraphs, labels } = await readDocx(await contract());
  assert.match(numberedParts(paragraphs, 100_000, labels).join(""), /number="2\.2">Either party/);
  const edit = plannedEdit(paragraphs, { find: `2.2 ${TERM}`, replace: `2.2 ${TERM.replace("thirty (30)", "sixty (60)")}`, reason: "Longer." });
  assert.equal(edit.find, TERM);
  assert.ok(edit.replace.startsWith("Either party") && edit.replace.includes("sixty (60)"));
});

test("a reference to an automatic clause number is not reported as missing", async () => {
  const { paragraphs, labels } = await readDocx(await contract());
  const missing = (l: string[]) => proofread(paragraphs, l).filter((i) => /2\.2/.test(JSON.stringify(i)));
  assert.deepEqual(missing(labels), []);
});

test("lines of a PDF are joined back into paragraphs", () => {
  const long = "The Tenant shall pay the rent on the first day of every month and";
  const blocks = textBlocks([`1. Rent\n${long}\nshall not hold it back.\n2. Term\nFive years.`], true);
  assert.deepEqual(blocks.map((b) => b.text), ["1. Rent", `${long} shall not hold it back.`, "2. Term", "Five years."]);
});

test("only the words that changed are marked", () => {
  assert.deepEqual(changesBetween("on thirty days notice", "on sixty days notice"), [{ start: 3, end: 9, insert: "sixty" }]);
  assert.deepEqual(changesBetween("pay $240,000 now", "pay $250,000 now"), [{ start: 5, end: 12, insert: "250,000" }]);
  assert.deepEqual(changesBetween("same", "same"), []);
  const was = "one two three four";
  const now = "one 2 3 four five";
  const out = [...changesBetween(was, now)].sort((a, b) => b.start - a.start).reduce((t, c) => t.slice(0, c.start) + c.insert + t.slice(c.end), was);
  assert.equal(out, now);
});

test("typed edits become tracked changes in the person's name, and can be accepted or rejected", async () => {
  const file = await contract();
  const { blocks } = await readWord(file);
  const i = (text: string) => blocks.findIndex((b) => b.text.startsWith(text));
  const before = await linesOf(file);
  const out = await applyTyped(
    file,
    [
      { paragraph: i("Either party"), was: TERM, text: TERM.replace("thirty (30)", "sixty (60)") },
      { paragraph: i("after a material"), was: "after a material breach;", text: null },
      { paragraph: i("$240,000"), was: "$240,000", text: "$250,000" },
    ],
    [{ after: i("The Supplier"), texts: ["The Supplier shall keep records.", "The Customer may inspect them."] }, { after: i("Fees"), texts: ["Fees are in US dollars."] }],
    ME,
  );
  await assertValid(out);
  const { changes } = await trackedChanges(out);
  assert.ok(changes.length >= 6);
  assert.deepEqual(new Set(changes.map((c) => c.author)), new Set([ME]));
  const now = await settle(out, true);
  const want = ["1.2 The Supplier shall keep records.", "1.3 The Customer may inspect them.", "2.2 Either party may end this Agreement on sixty (60) days notice.", "(a) after insolvency.", "3.1 Fees are in US dollars.", "$250,000"];
  want.forEach((line) => assert.ok(now.includes(line), `${line} is missing from ${now.join("\n")}`));
  assert.ok(!now.some((l) => l.includes("material breach")));
  assert.deepEqual(await settle(out, false), before);
});

test("editing a file that was already edited keeps both people's changes", async () => {
  const first = await applyTyped(await contract(), [{ paragraph: 5, was: TERM, text: TERM.replace("thirty (30)", "sixty (60)") }], [], ME);
  const now = (await readWord(first)).blocks[5].text;
  const second = await applyTyped(first, [{ paragraph: 5, was: now, text: now.replace("sixty (60)", "ninety (90)") }], [], "Ana Ruiz");
  await assertValid(second);
  assert.ok((await settle(second, true)).includes("2.2 Either party may end this Agreement on ninety (90) days notice."));
});

test("text that has changed since it was opened, or sits in a locked field, stops the save", async () => {
  await assert.rejects(applyTyped(await contract(), [{ paragraph: 5, was: "Old words", text: "New" }], [], ME), /has changed since you opened it/);
  await assert.rejects(applyTyped(await contract(), [], [{ after: 999, texts: ["New"] }], ME), /has changed since you opened it/);
  const body = '<w:p><w:r><w:t xml:space="preserve">Signed by </w:t></w:r><w:sdt><w:sdtPr><w:lock w:val="sdtContentLocked"/></w:sdtPr><w:sdtContent><w:r><w:t>Acme Inc</w:t></w:r></w:sdtContent></w:sdt></w:p>';
  const was = (await readWord(await contract(body))).blocks[0].text;
  await assert.rejects(applyTyped(await contract(body), [{ paragraph: 0, was, text: was.replace("Acme", "Apex") }], [], ME), /can't change it/);
});

test("the whole sample reads the same before and after a save with no changes to accept", async () => {
  assert.deepEqual(await linesOf(await contract(BODY)), await linesOf(await applyTyped(await contract(BODY), [], [], ME)));
});
