// Tracked changes already in a Word file: list them, then accept or reject each one.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { applyRedline } from "../lib/redline";
import { trackedChanges, settleChanges } from "../lib/tracked-changes";

const by = (author: string) => `w:id="1" w:author="${author}" w:date="2026-03-01T10:00:00Z"`;
const run = (text: string, pr = "") => `<w:r>${pr}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const ins = (text: string, author = "Ana") => `<w:ins ${by(author)}>${run(text)}</w:ins>`;
const del = (text: string, author = "Ana") => `<w:del ${by(author)}><w:r><w:delText xml:space="preserve">${text}</w:delText></w:r></w:del>`;
const mark = (tag: string, author = "Ana") => `<w:pPr><w:rPr><w:${tag} ${by(author)}/></w:rPr></w:pPr>`;
const p = (inner: string) => `<w:p>${inner}</w:p>`;

async function word(body: string, more: Record<string, string> = {}): Promise<Buffer> {
  const zip = new JSZip();
  const wrap = (tag: string, inner: string) => `<?xml version="1.0"?><w:${tag} xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${inner}</w:${tag}>`;
  zip.file("word/document.xml", wrap("document", `<w:body>${body}<w:sectPr/></w:body>`));
  Object.entries(more).forEach(([name, inner]) => zip.file(`word/${name}.xml`, wrap("hdr", inner)));
  return zip.generateAsync({ type: "nodebuffer" });
}
const xml = async (file: Buffer, part = "document") => (await (await JSZip.loadAsync(file)).file(`word/${part}.xml`)?.async("string")) ?? "";
/** The paragraphs of the body, as a reader sees them. */
const seen = async (file: Buffer, part = "document") =>
  Array.from((await xml(file, part)).matchAll(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g), (m) => Array.from(m[0].matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g), (t) => t[1]).join(""));
const all = async (file: Buffer, accept: boolean) => (await settleChanges(file, (await trackedChanges(file)).changes.map((c) => ({ id: c.id, accept })))).file;
const clean = async (file: Buffer) => assert.doesNotMatch(await xml(file), /<w:(ins|del|move\w+|\w+Change|delText)\b/);

test("a swap of words is one change, shown with the words around it", async () => {
  const file = await word(p(run("The term is ") + del("five") + ins("two") + run(" years from signing.")));
  const { changes } = await trackedChanges(file);
  assert.equal(changes.length, 1);
  const { id, ...c } = changes[0];
  assert.ok(id);
  assert.deepEqual(c, { kind: "text", author: "Ana", date: "2026-03-01T10:00:00Z", removed: "five", added: "two", before: "The term is ", after: " years from signing." });
  assert.deepEqual(await seen(await all(file, true)), ["The term is two years from signing."]);
  assert.deepEqual(await seen(await all(file, false)), ["The term is five years from signing."]);
  await clean(await all(file, true));
  await clean(await all(file, false));
});

test("each change is settled alone, and the rest stay tracked", async () => {
  const file = await word(p(run("Pay ") + ins("all ") + run("rent ") + ins("late", "Ben") + run(".")) + p(del("Gone.")));
  const { changes } = await trackedChanges(file);
  assert.deepEqual(changes.map((c) => [c.author, c.added, c.removed]), [["Ana", "all ", ""], ["Ben", "late", ""], ["Ana", "", "Gone."]]);
  const r = await settleChanges(file, [{ id: changes[0].id, accept: true }, { id: changes[1].id, accept: false }]);
  assert.equal(r.settled, 2);
  assert.deepEqual((await trackedChanges(r.file)).changes.map((c) => c.removed), ["Gone."]);
  assert.deepEqual(await seen(r.file), ["Pay all rent .", ""]);
});

test("a whole new paragraph is one change, and rejecting it leaves no empty line", async () => {
  const file = await word(p(run("One.")) + p(mark("ins") + ins("New clause.")) + p(run("Two.")));
  const { changes } = await trackedChanges(file);
  assert.equal(changes.length, 1);
  assert.deepEqual(await seen(await all(file, false)), ["One.", "Two."]);
  assert.deepEqual(await seen(await all(file, true)), ["One.", "New clause.", "Two."]);
  await clean(await all(file, true));
});

test("several deleted paragraphs in a row go together, in the right order", async () => {
  const file = await word(p(mark("del") + del("A")) + p(mark("del") + del("B")) + p(run("Keep.")));
  assert.equal((await trackedChanges(file)).changes.length, 1);
  assert.deepEqual(await seen(await all(file, true)), ["Keep."]);
  assert.deepEqual(await seen(await all(file, false)), ["A", "B", "Keep."]);
  const joined = await word(p(mark("del") + run("One ")) + p(mark("del") + run("two ")) + p(run("three.")));
  assert.deepEqual(await seen(await all(joined, true)), ["One two three."]);
});

test("words one person added and another deleted are two changes", async () => {
  const file = await word(p(run("x ") + `<w:ins ${by("Ana")}>${run("new ")}<w:del ${by("Ben")}><w:r><w:delText>words</w:delText></w:r></w:del></w:ins>`));
  const { changes } = await trackedChanges(file);
  assert.deepEqual(changes.map((c) => [c.author, c.added, c.removed]), [["Ana", "new ", ""], ["Ben", "", "words"]]);
  assert.deepEqual(await seen(await all(file, true)), ["x new "]);
  assert.deepEqual(await seen(await all(file, false)), ["x "]);
  assert.deepEqual(await seen((await settleChanges(file, [{ id: changes[0].id, accept: true }, { id: changes[1].id, accept: false }])).file), ["x new words"]);
});

test("formatting, table rows, moves and headers are handled too", async () => {
  const bold = `<w:rPr><w:b/><w:rPrChange ${by("Ana")}><w:rPr><w:i/></w:rPr></w:rPrChange></w:rPr>`;
  const row = (text: string, pr = "") => `<w:tr>${pr}<w:tc>${p(run(text))}</w:tc></w:tr>`;
  const move = (dir: string, inner: string) => `<w:move${dir}RangeStart w:id="7" w:author="Ana" w:name="move1"/>${inner}<w:move${dir}RangeEnd w:id="7"/>`;
  const moved = (tag: string) => `<w:${tag} ${by("Ana")}>${run("moved")}</w:${tag}>`;
  const file = await word(
    p(run("Bold", bold)) + `<w:tbl>${row("Old")}${row("New", `<w:trPr><w:ins ${by("Ana")}/></w:trPr>`)}</w:tbl>` + p(run("a ") + move("From", moved("moveFrom"))) + p(run("b ") + move("To", moved("moveTo"))),
    { header1: p(run("Draft ") + ins("2")) },
  );
  const { changes } = await trackedChanges(file);
  assert.deepEqual(changes.map((c) => c.kind), ["format", "row", "move", "text"]);
  assert.equal(changes[1].added, "New");
  const yes = await all(file, true);
  const no = await all(file, false);
  assert.deepEqual(await seen(yes), ["Bold", "Old", "New", "a ", "b moved"]);
  assert.deepEqual(await seen(no), ["Bold", "Old", "a moved", "b "]);
  assert.match(await xml(yes), /<w:b\/>/);
  assert.match(await xml(no), /<w:rPr><w:i\/><\/w:rPr>/);
  assert.deepEqual([await seen(yes, "header1"), await seen(no, "header1")], [["Draft 2"], ["Draft "]]);
  await clean(yes);
  await clean(no);
});

test("Whitlock's own redlines can be settled here", async () => {
  const { file } = await applyRedline(await word(p(run("The Recipient shall protect it."))), [{ find: "shall", replace: "will", reason: "Plain words" }]);
  const { changes } = await trackedChanges(file);
  assert.deepEqual(changes.map((c) => [c.author, c.removed, c.added]), [["Whitlock", "shall", "will"]]);
  assert.deepEqual(await seen(await all(file, true)), ["The Recipient will protect it."]);
});

test("a file with no changes, or a wrong id, is left alone", async () => {
  const file = await word(p(run("Same.")));
  assert.deepEqual((await trackedChanges(file)).changes, []);
  await assert.rejects(settleChanges(file, [{ id: "document:0", accept: true }]), /changed/i);
});
