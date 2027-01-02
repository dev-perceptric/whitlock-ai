import JSZip from "jszip";

// A small contract whose clause numbers are written by Word and not typed, as most real ones are.

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const TYPES = "application/vnd.openxmlformats-officedocument.wordprocessingml.";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const level = (i: number, format: string, text: string) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/></w:lvl>`;
export const plain = (text: string, props = "") => `<w:p><w:pPr>${props}</w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
export const clause = (text: string, depth: number, list = 1) => plain(text, `<w:numPr><w:ilvl w:val="${depth}"/><w:numId w:val="${list}"/></w:numPr>`);
export const heading = (text: string) => `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>${text}</w:t></w:r></w:p>`;
export const table = (rows: string[][]) => `<w:tbl>${rows.map((r) => `<w:tr>${r.map((c) => `<w:tc>${plain(c)}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`;
export const pageBreak = '<w:p><w:r><w:lastRenderedPageBreak/><w:t>New page starts here.</w:t></w:r></w:p>';

export const TERM = "Either party may end this Agreement on thirty (30) days notice.";
export const BODY = [
  plain("SERVICES AGREEMENT"),
  heading("Services"),
  clause("The Supplier shall provide the Services.", 1),
  heading("Term"),
  clause("This Agreement starts on the Effective Date.", 1),
  clause(TERM, 1),
  clause("after a material breach;", 2),
  clause("after insolvency.", 2),
  heading("Fees"),
  clause("The Customer shall pay the fees in Exhibit A, subject to Section 2.2.", 1),
  plain("EXHIBIT A"),
  table([["Service", "Fee"], ["Platform", "$240,000"]]),
  plain("Signed by both parties."),
].join("");

export async function contract(body = BODY): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${TYPES}document.main+xml"/><Override PartName="/word/numbering.xml" ContentType="${TYPES}numbering+xml"/></Types>`);
  zip.file("_rels/.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/_rels/document.xml.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${REL}/numbering" Target="numbering.xml"/></Relationships>`);
  zip.file("word/numbering.xml", `<w:numbering ${W}><w:abstractNum w:abstractNumId="0">${level(0, "decimal", "%1.")}${level(1, "decimal", "%1.%2")}${level(2, "lowerLetter", "(%3)")}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`);
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>${body}<w:sectPr/></w:body></w:document>`);
  return zip.generateAsync({ type: "nodebuffer" });
}
