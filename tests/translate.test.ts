// Translation: a French contract in Word becomes an English Word file with its headings, numbering
// and table kept; passages translate on their own; blank paragraphs stay blank.
// Runs in demo mode (no AI key), which uses a small French to English glossary.
// Run: npx tsx --conditions=react-server --test tests/translate.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { AlignmentType, Document, HeadingLevel, LevelFormat, Packer, Paragraph, Table, TableCell, TableRow, TextRun } from "docx";

delete process.env.ANTHROPIC_API_KEY;

const NUMBERING_REF = "articles";
// A paragraph style. Matches `<w:pStyle w:val="Heading1"/>`; rejects `<w:rStyle w:val="Strong"/>`.
// https://regex101.com/?regex=%3Cw%3ApStyle%20w%3Aval%3D%22%5B%5E%22%5D%2B%22%5C%2F%3E&testString=%3Cw%3ApStyle%20w%3Aval%3D%22Heading1%22%2F%3E
const PSTYLE_RE = /<w:pStyle w:val="[^"]+"\/>/;

async function frenchContract(): Promise<Buffer> {
  const article = (text: string) => new Paragraph({ text, numbering: { reference: NUMBERING_REF, level: 0 } });
  const doc = new Document({
    numbering: { config: [{ reference: NUMBERING_REF, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.START }] }] },
    sections: [
      {
        children: [
          new Paragraph({ text: "Contrat de prestation de services", heading: HeadingLevel.HEADING_1 }),
          new Paragraph({ children: [new TextRun({ text: "Entre les soussignés ", bold: true }), new TextRun("le Prestataire et le Client.")] }),
          new Paragraph({ text: "Durée", heading: HeadingLevel.HEADING_2 }),
          article("Le présent contrat est renouvelé automatiquement."),
          new Paragraph(""),
          new Paragraph({ text: "Paiement", heading: HeadingLevel.HEADING_2 }),
          article("Le Client doit payer chaque facture dans trente jours."),
          new Table({ rows: [new TableRow({ children: [new TableCell({ children: [new Paragraph("Prix")] }), new TableCell({ children: [new Paragraph("Durée")] })] })] }),
          new Paragraph({ text: "Loi applicable", heading: HeadingLevel.HEADING_2 }),
          article("Le présent contrat est régi par le droit français."),
        ],
      },
    ],
  });
  return Packer.toBuffer(doc);
}

type Lib = { translate: typeof import("../lib/translate"); redline: typeof import("../lib/redline") };
const load = async (): Promise<Lib> => ({ translate: await import("../lib/translate"), redline: await import("../lib/redline") });

/** Every w:p element, as XML. */
async function paragraphsXml(buf: Buffer): Promise<string[]> {
  const xml = (await (await JSZip.loadAsync(buf)).file("word/document.xml")?.async("string")) ?? "";
  const { redline } = await load();
  return Array.from(xml.matchAll(redline.PARA_RE), (m) => m[0]);
}

test("a French contract translates to English in Word with its headings, numbering and table kept", async () => {
  const lib = await load();
  const before = await frenchContract();
  const after = await lib.translate.translateDocx(before, "en");
  const text = await lib.redline.docxParagraphs(after);
  assert.equal(text[0], "Services Agreement", "the title is translated");
  assert.ok(text.includes("Governing law"), "headings are translated");
  assert.ok(text.some((t) => t.includes("thirty days")), "numbered articles are translated");
  assert.ok(text.some((t) => t.startsWith("Between the undersigned")), "a paragraph with two runs becomes one translated run");
  assert.ok(text.includes("Price"), "table cells are translated");

  const oldXml = await paragraphsXml(before);
  const newXml = await paragraphsXml(after);
  assert.equal(newXml.length, oldXml.length, "the same number of paragraphs");
  const stylesOf = (xs: string[]) => xs.map((p) => p.match(PSTYLE_RE)?.[0] ?? "");
  assert.deepEqual(stylesOf(newXml), stylesOf(oldXml), "every paragraph keeps its style, so headings stay headings");
  const numbered = (xs: string[]) => xs.filter((p) => p.includes("<w:numPr>")).length;
  assert.equal(numbered(newXml), numbered(oldXml), "numbered paragraphs keep their numbering");
  assert.ok(newXml.some((p) => p.includes("<w:b/>") && p.includes("Between the undersigned")), "the first run keeps its bold");
  const blank = (await lib.redline.docxParagraphs(before)).indexOf("");
  assert.ok(blank > 0);
  assert.equal(text[blank], "", "a blank paragraph stays blank");
});

test("a passage translates, and text that needs no change stays the same", async () => {
  const { translate } = await load();
  assert.equal(await translate.translatePassage("Le Prestataire doit payer les frais.", "en"), "The Provider must pay the fees.");
  assert.deepEqual(await translate.translateTexts(["", "  ", "Durée"], "en"), ["", "  ", "Term"]);
  assert.equal(translate.demoTranslate("Durée", "fr"), "Durée", "the demo glossary only goes into English");
});

test("the translated copy is named after the language", async () => {
  const { translate } = await load();
  assert.equal(translate.translatedName("Contrat.docx", "en"), "Contrat (English).docx");
  assert.equal(translate.translatedName("Bail commercial.pdf", "de"), "Bail commercial (German).docx");
  assert.equal(translate.translatedName("Notes", "es"), "Notes (Spanish).docx");
});

test("only known languages are accepted", async () => {
  const { isLanguage } = await import("../lib/languages");
  assert.ok(isLanguage("fr"));
  assert.ok(!isLanguage("xx"));
  assert.ok(!isLanguage("toString"), "names on every object are not languages");
});
