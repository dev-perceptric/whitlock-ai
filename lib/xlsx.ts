import JSZip from "jszip";

// Writes a small Excel workbook: bold frozen header, wrapped text and filters on each sheet.

export type Sheet = { name: string; rows: (string | number)[][]; widths: number[]; frozenColumns?: number };

const MAX_CELL = 32_767; // Excel's own limit
const MAX_NAME = 31;
const DEFAULT_WIDTH = 18;
const LETTERS = 26;
const CODE_A = 65;
const PLAIN = 1;
const HEADER = 2;

/** Column 0 is A, 25 is Z, 26 is AA. */
function columnName(i: number): string {
  const rest = Math.floor(i / LETTERS);
  return `${rest ? columnName(rest - 1) : ""}${String.fromCharCode(CODE_A + (i % LETTERS))}`;
}

/** Characters XML allows. One it refuses, like U+FFFF or half of a surrogate pair, would stop the whole file from opening. */
const isXmlChar = (c: string) => c === "\n" || c === "\t" || (c >= " " && !/^[\uFFFE\uFFFF\p{Cs}]$/u.test(c));
const escapeXml = (s: string) =>
  Array.from(s).filter(isXmlChar).join("").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/** Excel refuses \ / ? * [ ] : in a sheet name, and names over 31 characters. */
const sheetName = (s: string, i: number) => Array.from(s).filter((c) => !"\\/?*[]:".includes(c)).join("").trim().slice(0, MAX_NAME) || `Sheet ${i + 1}`;

function cellXml(value: string | number, row: number, column: number): string {
  const at = `r="${columnName(column)}${row + 1}" s="${row === 0 ? HEADER : PLAIN}"`;
  // Text is stored as text, so a cell that starts with "=" is never run as a formula.
  return typeof value === "number" ? `<c ${at}><v>${value}</v></c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value.slice(0, MAX_CELL))}</t></is></c>`;
}

function sheetXml(s: Sheet): string {
  const width = Math.max(1, ...s.rows.map((r) => r.length));
  const frozen = s.frozenColumns ?? 0;
  const corner = `${columnName(frozen)}2`;
  const cols = Array.from({ length: width }, (_, i) => `<col min="${i + 1}" max="${i + 1}" width="${s.widths[i] ?? DEFAULT_WIDTH}" customWidth="1"/>`).join("");
  const rows = s.rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cellXml(v, i, c)).join("")}</row>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ${frozen ? `xSplit="${frozen}" ` : ""}ySplit="1" topLeftCell="${corner}" activePane="${frozen ? "bottomRight" : "bottomLeft"}" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rows}</sheetData><autoFilter ref="A1:${columnName(width - 1)}${Math.max(1, s.rows.length)}"/></worksheet>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1ECE4"/></patternFill></fill></fills><borders count="2"><border/><border><bottom style="thin"><color rgb="FFD9D2C7"/></bottom></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs></styleSheet>`;

const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const SHEET_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml";

export const XLSX_MIME = `${SHEET_TYPE}.sheet`;

export async function buildXlsx(sheets: Sheet[]): Promise<Buffer> {
  const zip = new JSZip();
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const each = (line: (s: Sheet, i: number) => string) => sheets.map(line).join("");
  zip.file(
    "[Content_Types].xml",
    `${xml}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${SHEET_TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${SHEET_TYPE}.styles+xml"/>${each((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${SHEET_TYPE}.worksheet+xml"/>`)}</Types>`,
  );
  zip.file("_rels/.rels", `${xml}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file("xl/workbook.xml", `${xml}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${each((s, i) => `<sheet name="${escapeXml(sheetName(s.name, i))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)}</sheets></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `${xml}<Relationships xmlns="${PACKAGE}/relationships">${each((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`);
  zip.file("xl/styles.xml", STYLES);
  sheets.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)));
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
