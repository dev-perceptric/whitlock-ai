// Redlines in real Word files: links, form fields, tracked insertions, text boxes and repeated wording.
// No database needed. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { DOMParser } from "@xmldom/xmldom";
import JSZip from "jszip";
import { applyRedline, docxParagraphs, readDocx, type Edit } from "../lib/redline";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const NS = `xmlns:w="${W}" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wps="urn:wps" xmlns:v="urn:v" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"`;
const ANA = 'w:id="1" w:author="Ana" w:date="2026-03-01T10:00:00Z"';

const r = (text: string, look = "") => `<w:r>${look}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const p = (...inner: string[]) => `<w:p>${inner.join("")}</w:p>`;
const fld = (type: string) => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`;
const field = (code: string, shown: string) => `${fld("begin")}<w:r><w:instrText xml:space="preserve">${code}</w:instrText></w:r>${fld("separate")}${r(shown)}${fld("end")}`;
const box = (text: string) =>
  `<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wps:txbx><w:txbxContent>${p(r(text))}</w:txbxContent></wps:txbx></w:drawing></mc:Choice><mc:Fallback><w:pict><v:textbox><w:txbxContent>${p(r(text))}</w:txbxContent></v:textbox></w:pict></mc:Fallback></mc:AlternateContent></w:r>`;

async function word(body: string, more: Record<string, string> = {}): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8"?><w:document ${NS}><w:body>${body}<w:sectPr/></w:body></w:document>`);
  Object.entries(more).forEach(([name, inner]) => zip.file(`word/${name}.xml`, `<w:hdr ${NS}>${inner}</w:hdr>`));
  return zip.generateAsync({ type: "nodebuffer" });
}

const xmlOf = async (file: Buffer) => (await (await JSZip.loadAsync(file)).file("word/document.xml")?.async("string")) ?? "";
const kids = (el: Element) => Array.from({ length: el.childNodes.length }, (_, i) => el.childNodes[i]).filter((n): n is Element => n.nodeType === 1);

/** The rules Word is strict about. Anything that breaks one makes Word say the file is damaged. */
async function assertValid(file: Buffer): Promise<void> {
  const problems: string[] = [];
  const doc = new DOMParser({ errorHandler: (level, msg) => problems.push(`${level}: ${msg}`) }).parseFromString(await xmlOf(file), "text/xml") as unknown as Document;
  const ids: string[] = [];
  const walk = (el: Element, up: string[]): void => {
    const name = el.localName ?? "";
    const own = up.slice(up.lastIndexOf("txbxContent") + 1);
    if (name === "p" && own.includes("p")) problems.push("a paragraph inside a paragraph");
    if (name === "ins" && own.some((u) => u === "ins" || u === "moveTo")) problems.push("an insertion inside an insertion");
    if (name === "del" && own.includes("del")) problems.push("a deletion inside a deletion");
    if (name === "t" && own.includes("del")) problems.push("live text inside a deletion");
    if (name === "delText" && !own.includes("del")) problems.push("deleted text outside a deletion");
    if (name === "r" && own.includes("r")) problems.push("a run inside a run");
    if (name.startsWith("comment") && up.includes("txbxContent")) problems.push("a comment inside a text box");
    if (name === "rPr" && own[own.length - 1] === "r" && kids(el.parentNode as Element)[0] !== el) problems.push("formatting after the text");
    if (name === "pPr" && kids(el.parentNode as Element)[0] !== el) problems.push("paragraph settings after the text");
    if ((name === "ins" || name === "del") && !up.includes("Fallback") && up[up.length - 1] !== "rPr") ids.push(el.getAttribute("w:id") ?? "");
    kids(el).forEach((k) => walk(k, [...up, name]));
  };
  walk(doc.documentElement, []);
  if (new Set(ids).size !== ids.length) problems.push("two changes with one id");
  const count = (name: string) => doc.getElementsByTagNameNS(W, name).length;
  if (count("commentRangeStart") !== count("commentRangeEnd") || count("commentRangeEnd") !== count("commentReference")) problems.push("a comment with no start or end");
  assert.deepEqual(problems, []);
}

const edit = (find: string, replace: string, paragraph?: number): Edit => ({ find, replace, reason: "Why.", ...(paragraph === undefined ? {} : { paragraph }) });

/** Apply the edits, check the file, and give back the paragraphs as they read once every change is accepted. */
async function redline(body: string, ...edits: Edit[]) {
  const out = await applyRedline(await word(body), edits);
  await assertValid(out.file);
  return { ...out, paragraphs: await docxParagraphs(out.file), xml: await xmlOf(out.file) };
}

test("text in links, form fields, tracked insertions, tabs and line breaks is read", async () => {
  const file = await word(
    [
      p(r("See "), `<w:hyperlink w:anchor="x">${r("Schedule A")}</w:hyperlink>`, r(" today.")),
      p(r("Pay "), `<w:ins ${ANA}>${r("ninety (90) ")}</w:ins>`, `<w:del ${ANA}><w:r><w:delText>thirty </w:delText></w:r></w:del>`, r("days.")),
      p(`<w:sdt><w:sdtPr><w:text/></w:sdtPr><w:sdtContent>${r("Acme Inc")}</w:sdtContent></w:sdt>`, r(" agrees")),
      p("<w:r><w:t>1.1</w:t><w:tab/><w:t>Fees</w:t><w:br/><w:t>Due now</w:t></w:r>"),
      p(r("Under Section "), field(" REF a ", "4.2"), r(", yes.")),
      `<w:sdt><w:sdtContent>${p(r("In a block"))}</w:sdtContent></w:sdt>`,
    ].join(""),
  );
  assert.deepEqual(await docxParagraphs(file), ["See Schedule A today.", "Pay ninety (90) days.", "Acme Inc agrees", "1.1\tFees\nDue now", "Under Section 4.2, yes.", "In a block"]);
});

test("an edit inside a link, a form field or a field lands there", async () => {
  const link = await redline(p(r("See "), `<w:hyperlink w:anchor="x">${r("Schedule A")}</w:hyperlink>`, r(" today.")), edit("See Schedule A today", "See Schedule B today"));
  assert.deepEqual(link.paragraphs, ["See Schedule B today."]);
  const form = await redline(p(`<w:sdt><w:sdtPr><w:text/></w:sdtPr><w:sdtContent>${r("Acme Inc")}</w:sdtContent></w:sdt>`, r(" agrees")), edit("Acme Inc", "Beta Inc"));
  assert.deepEqual(form.paragraphs, ["Beta Inc agrees"]);
  const ref = await redline(p(r("Under Section "), field(" REF a ", "4.2"), r(", yes.")), edit("Section 4.2, yes", "Section 5.1, yes"));
  assert.deepEqual(ref.paragraphs, ["Under Section 5.1, yes."]);
  assert.match(ref.xml, /<w:delInstrText/, "the field goes with its text, so Word can't bring the old number back");
});

test("an edit inside someone else's tracked insertion keeps both marks apart", async () => {
  const body = p(r("Pay within "), `<w:ins ${ANA}>${r("ninety (90) days")}</w:ins>`, r(" of notice."));
  const out = await redline(body, edit("ninety (90) days", "sixty (60) days"));
  assert.deepEqual(out.paragraphs, ["Pay within sixty (60) days of notice."]);
  const add = await redline(body, edit("ninety (90) days", "ninety (90) business days"));
  assert.deepEqual(add.paragraphs, ["Pay within ninety (90) business days of notice."]);
});

test("text that is formatted with a tracked change is still edited cleanly", async () => {
  const look = `<w:rPr><w:b/><w:rPrChange ${ANA}><w:rPr><w:i/></w:rPr></w:rPrChange></w:rPr>`;
  const out = await redline(p(r("The term is five years.", look)), edit("five years", "two years"));
  assert.deepEqual(out.applied, [true]);
  assert.deepEqual(out.paragraphs, ["The term is two years."]);
  assert.equal(out.xml.match(/<w:rPrChange/g)?.length, 3, "each part of the old text keeps its mark, and the new words have none");
});

test("a text box is read and edited, and the paragraph around it stays whole", async () => {
  const body = p(r("Before "), box("Rent is $100 a month."), r("after.")) + p(r("Next."));
  const file = await word(body);
  assert.deepEqual(await docxParagraphs(file), ["Before after.", "Rent is $100 a month.", "Next."]);
  const out = await redline(body, edit("$100 a month", "$90 a month"), edit("Before after", "Before and after"), edit("Next", "Last"));
  assert.deepEqual(out.applied, [true, true, true]);
  assert.deepEqual(out.paragraphs, ["Before and after.", "Rent is $90 a month.", "Last."]);
  assert.equal(out.xml.match(/>\$90</g)?.length, 2, "old versions of Word show the same words");
});

test("repeated wording is changed in its own paragraph, or left alone when nobody can tell which one is meant", async () => {
  const body = p(r("Seller will give thirty (30) days notice.")) + p(r("Other.")) + p(r("Buyer will give thirty (30) days notice."));
  const right = await redline(body, edit("thirty (30) days", "ten (10) days", 2));
  assert.deepEqual(right.paragraphs, ["Seller will give thirty (30) days notice.", "Other.", "Buyer will give ten (10) days notice."]);
  const unsure = await redline(body, edit("thirty (30) days", "ten (10) days"));
  assert.deepEqual(unsure.why, ["repeated"]);
  assert.deepEqual(unsure.paragraphs, await docxParagraphs(await word(body)), "nothing changed");
  const wrongPlace = await redline(body, edit("thirty (30) days", "ten (10) days", 1));
  assert.deepEqual(wrongPlace.why, ["repeated"]);
  const twice = await redline(p(r("Fee of $5 and fee of $5.")), edit("$5", "$6", 0));
  assert.deepEqual(twice.why, ["repeated"]);
  const moved = await redline(body, edit("Buyer will give", "Buyer must give", 0));
  assert.deepEqual(moved.applied, [true], "wording that is in the file once is found wherever it is");
});

test("edits that overlap say so, and edits side by side all land", async () => {
  const out = await redline(p(r("Buyer shall pay all invoices within net 30 days.")), edit("shall pay all invoices", "must settle bills"), edit("pay all invoices", "pay every invoice"), edit("net 30 days", "net 45 days"), edit("days.", "days. Late fees apply."));
  assert.deepEqual(out.why, [null, "overlap", null, null]);
  assert.deepEqual(out.paragraphs, ["Buyer must settle bills within net 45 days. Late fees apply."]);
});

test("a locked field and a list are left alone and reported", async () => {
  const list = `<w:sdt><w:sdtPr><w:dropDownList/></w:sdtPr><w:sdtContent>${r("Delaware")}</w:sdtContent></w:sdt>`;
  const out = await redline(p(r("Law: "), list, r(" applies.")), edit("Delaware", "New York"), edit("Law", "The law"), edit("Delaware applies", "Delaware always applies"));
  assert.deepEqual(out.why, ["protected", null, null]);
  assert.deepEqual(out.paragraphs, ["The law: Delaware always applies."]);
});

test("new lines and tabs in new text become real ones, and characters Word can't hold are dropped", async () => {
  const out = await redline(p(r("End.")), edit("End.", "End.\n9. New\tclause\u0007"));
  assert.deepEqual(out.paragraphs, ["End.\n9. New\tclause"]);
  assert.match(out.xml, /<w:br\/>/);
});

test("what has no readable text is reported", async () => {
  const body = p(r("Hi "), "<w:r><w:drawing/></w:r>", "<w:r><w:drawing/></w:r>", "<m:oMath/>", "<w:r><w:sym/></w:r>") + p(box("In a box"));
  const notes = await readDocx(await word(body, { header1: p(r("Confidential draft")), header2: p(r("Confidential draft")), footer1: p(r("Page "), field(" PAGE ", "3")), footnotes: `<w:footnote>${p(r("See the annex."))}</w:footnote>` }));
  assert.equal(notes.unread, "Whitlock didn't read everything in this file. It left out 2 pictures, 1 equation, 1 symbol, 1 footnote and 1 header. Please check those yourself.");
  assert.equal((await readDocx(await word(p(r("Plain"))))).unread, "");
});

test("insertions at the edges of links and fields stay outside them", async () => {
  const link = `<w:hyperlink w:anchor="x">${r("Schedule A ")}</w:hyperlink>`;
  const out = await redline(p(link), edit("Schedule A ", "Schedule A and B "));
  assert.deepEqual(out.paragraphs, ["Schedule A and B "]);
  assert.match(out.xml, /<\/w:hyperlink><w:commentRangeStart[^>]*><w:ins/);
  const start = await redline(p(field(" REF a ", "4.2"), r(" ends.")), edit("4.2 ends", "Section 4.2 ends"));
  assert.deepEqual(start.paragraphs, ["Section 4.2 ends."]);
  assert.ok(start.xml.indexOf("<w:ins") < start.xml.indexOf("<w:fldChar"));
});
