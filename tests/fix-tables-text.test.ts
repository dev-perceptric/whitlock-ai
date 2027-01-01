import assert from "node:assert/strict";
import { test } from "node:test";
import JSZip from "jszip";
import { cellLabel } from "../lib/cell-label";
import { matchPeople, mentionedIn, typedMention } from "../lib/mentions";
import { buildXlsx } from "../lib/xlsx";

const dana = { id: "1", name: "Dana Lee" };
const danaLeeson = { id: "2", name: "Dana Leeson" };
const sam = { id: "3", name: "Sam Ortiz" };
const sam2 = { id: "4", name: "Sam Ortiz" };
const TEAM = [dana, danaLeeson, sam, sam2];

test("typing @ and a name finds the people it could be", () => {
  const typed = typedMention("Please ask @da", "Please ask @da".length);
  assert.deepEqual(typed, { start: 11, query: "da" });
  assert.deepEqual(matchPeople(TEAM, "da"), [dana, danaLeeson]);
  assert.deepEqual(matchPeople(TEAM, "orti"), [sam, sam2]);
  assert.deepEqual(matchPeople(TEAM, "Dana please"), []);
  assert.equal(typedMention("lee@firm", "lee@firm".length), null, "an email address is not a mention");
});

test("only people named in the finished comment are mentioned", () => {
  assert.deepEqual(mentionedIn("@Dana Lee please check", TEAM, []), ["1"]);
  assert.deepEqual(mentionedIn("@dana leeson, see this", TEAM, []), ["2"]);
  assert.deepEqual(mentionedIn("Please check", TEAM, ["1"]), [], "a name taken out of the text is not told");
  assert.deepEqual(mentionedIn("@Sam Ortiz", TEAM, ["4"]), ["4"], "the person picked from the list");
});

test("a cell tells a screen reader its answer and what to check", () => {
  const cell = { status: "done", answer: "New York", found: true, note: "", stale: true, manual: false };
  assert.equal(cellLabel("Law", "lease.pdf", "ready", cell, 1), "Law for lease.pdf: New York. Out of date. 1 open comment");
  assert.equal(cellLabel("Law", "lease.pdf", "ready", { ...cell, stale: false, status: "error", found: false }, 0), "Law for lease.pdf: error, could not be read");
  assert.equal(cellLabel("Law", "lease.pdf", "ready", undefined, 0), "Law for lease.pdf: not filled yet");
});

test("characters Excel can't open are left out of the sheet", async () => {
  const half = "\ud83d";
  const zip = await JSZip.loadAsync(await buildXlsx([{ name: "A", widths: [10], rows: [["h"], [`bad\uffff${half}text 😀`]] }]));
  const xml = await zip.file("xl/worksheets/sheet1.xml")?.async("string");
  assert.ok(xml?.includes("badtext 😀"));
});
