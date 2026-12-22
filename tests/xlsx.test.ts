// The Excel file a review table exports, and the suggested questions for a new column.
import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { buildXlsx } from "../lib/xlsx";
import { suggestColumn } from "../lib/column-suggest";

delete process.env.ANTHROPIC_API_KEY;

async function sheets(data: Buffer) {
  const zip = await JSZip.loadAsync(data);
  const read = async (name: string) => (await zip.file(name)?.async("string")) ?? "";
  return { zip, workbook: await read("xl/workbook.xml"), one: await read("xl/worksheets/sheet1.xml"), two: await read("xl/worksheets/sheet2.xml") };
}

test("an Excel file has one sheet per table, a frozen header row and filters", async () => {
  const s = await sheets(await buildXlsx([
    { name: "Review", widths: [30, 40], frozenColumns: 1, rows: [["Document", "Law"], ["lease-1.docx", "New York"]] },
    { name: "Sources", widths: [30], rows: [["Page"], [4]] },
  ]));
  assert.match(s.workbook, /name="Review"[^>]*\/>.*name="Sources"/);
  assert.match(s.one, /ySplit="1"/);
  assert.match(s.one, /xSplit="1"/);
  assert.match(s.one, /<autoFilter ref="A1:B2"\/>/);
  assert.match(s.two, /<c r="A2"[^>]*><v>4<\/v><\/c>/, "a number is a real number");
});

test("cell text is escaped, never a formula, and cut at Excel's limit", async () => {
  const s = await sheets(await buildXlsx([{ name: "A/B: [x]*? and a very long sheet name indeed", widths: [], rows: [["=1+1", "Smith & Sons <Ltd>\u0007", "x".repeat(40_000)]] }]));
  assert.doesNotMatch(s.one, /<f>/);
  assert.match(s.one, />=1\+1<\/t>/);
  assert.match(s.one, /Smith &amp; Sons &lt;Ltd&gt;<\/t>/, "control characters are dropped");
  assert.ok(!s.one.includes("x".repeat(32_768)));
  const name = s.workbook.match(/<sheet name="([^"]*)"/)?.[1] ?? "";
  assert.ok(name.length <= 31 && !/[\\/?*[\]:]/.test(name), name);
});

test("a known column name gets a ready question, format and choices", async () => {
  const law = await suggestColumn("Governing Law");
  assert.equal(law.kind, "text");
  assert.match(law.question, /law/i);
  assert.equal((await suggestColumn("Mutual or one-way")).kind, "tag");
  assert.equal((await suggestColumn("Change of control")).kind, "text");
  assert.doesNotMatch((await suggestColumn("Term sheet date")).question, /renew/i, "a word inside another name is not a match");
});

test("any other name still gets a question in demo mode", async () => {
  const s = await suggestColumn("Parking rights");
  assert.match(s.question, /parking rights/i);
});
