import "server-only";
import JSZip from "jszip";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { escapeAttr, asData, aiMode, AiError, checkStop, claude, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { guardUsage, trackUsage } from "./usage";
import { cleanInsert, closeXml, openXml, paragraphsOf, textOf, unreadIn, writeChange, type Change, type Unread } from "./redline-xml";
import { placeFind, type Why } from "./textmatch";
import { numberTag, withoutNumber } from "./paragraph-number";
import { readWord } from "./word-text";
import { withFirm } from "./firm-profile";

// Redlines: Claude proposes edits as {find, replace, reason}. We write each
// edit into the Word file as a real tracked change (w:del + w:ins by
// "Whitlock") with the reason as a Word comment, so the lawyer can accept or
// reject it in Word. An edit must match text inside one paragraph exactly.

/** `paragraph` is where the edit belongs, counted from 0. Without it, `find` has to be in the file exactly once. */
export type Edit = { find: string; replace: string; reason: string; paragraph?: number };
export type PlannedEdit = Edit & { found: boolean; why?: Why | null };

const AUTHOR = "Whitlock";
const INITIALS = "W";
// Revision and comment ids only need to be unique in the file. These start high
// so they do not clash with ids the file already has.
const REVISION_ID_BASE = 90_000;
const COMMENT_ID_BASE = 80_000;
const MAX_PROMPT_CHARS = 300_000;
const DEMO_PARAGRAPH_CHARS = 300;

const DOC_PATH = "word/document.xml";
const COMMENTS_PATH = "word/comments.xml";
const RELS_PATH = "word/_rels/document.xml.rels";
const TYPES_PATH = "[Content_Types].xml";
const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const COMMENTS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments";
const COMMENTS_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml";

// Used by lib/translate.ts, which swaps the text of a Word file in place.
// A whole paragraph. Matches `<w:p w:rsidR="1"><w:r>..</w:r></w:p>` and `<w:p/>`; rejects `<w:pPr>` on its own.
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%3Cw%3Ap%28%3F%3D%5B%5Cs%3E%2F%5D%29%5B%5E%3E%5D%2A%3F%28%3F%3A%5C%2F%3E%7C%3E%5B%5Cs%5CS%5D%2A%3F%3C%5C%2Fw%3Ap%3E%29&testString=%3Cw%3Ap%20w%3ArsidR%3D%221%22%3E%3Cw%3Ar%3E%3Cw%3At%3Ehi%3C%2Fw%3At%3E%3C%2Fw%3Ar%3E%3C%2Fw%3Ap%3E%3Cw%3Ap%2F%3E
export const PARA_RE = /<w:p(?=[\s>/])[^>]*?(?:\/>|>[\s\S]*?<\/w:p>)/g;
// The text inside one w:t element. In `<w:t xml:space="preserve">Term </w:t>` it captures "Term "; rejects `<w:tab/>`.
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%3Cw%3At%28%3F%3A%5Cs%5B%5E%3E%5D%2A%29%3F%3E%28%5B%5Cs%5CS%5D%2A%3F%29%3C%5C%2Fw%3At%3E&testString=%3Cw%3At%20xml%3Aspace%3D%22preserve%22%3ETerm%20%3C%2Fw%3At%3E%3Cw%3Atab%2F%3E
export const WT_RE = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
// An XML entity we decode. Matches "&amp;" and "&#8217;"; rejects "&amp" with no semicolon.
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%26%28amp%7Clt%7Cgt%7Cquot%7Capos%7C%23%5Cd%2B%7C%23x%5B%5Cda-f%5D%2B%29%3B&testString=A%20%26amp%3B%20B%20%26%238217%3B%20%26amp
const ENTITY_RE = /&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi;
// Characters that must be escaped in XML text. Matches "&", "<", ">" in "a<b & c"; rejects "abc".
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%5B%26%3C%3E%5D&testString=a%3Cb%20%26%20c%20abc
const XML_SPECIAL_RE = /[&<>]/g;
// A comment or revision id attribute. In `<w:comment w:id="12" ...>` it captures "12"; rejects `w:idx="3"`.
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=w%3Aid%3D%22%28%5Cd%2B%29%22&testString=%3Cw%3Acomment%20w%3Aid%3D%2212%22%3E%20w%3Aidx%3D%223%22
const WID_RE = /w:id="(\d+)"/g;
// One sentence, for the demo plan. In "The term is one year. It renews." it matches "The term is one year. "; rejects nothing (any text is a sentence).
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%5B%5E.%21%3F%5D%2B%5B.%21%3F%5D%2A%5Cs%2A&testString=The%20term%20is%20one%20year.%20It%20renews.
const SENTENCE_RE = /[^.!?]+[.!?]*\s*/g;
// The word "shall", for the demo plan. Matches "shall" in "Buyer shall pay"; rejects "shallow".
// Test: https://regex101.com/?flavor=javascript&regex=%5Cbshall%5Cb&testString=Buyer%20shall%20pay%20shallow
const SHALL_RE = /\bshall\b/;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
const HEX_RADIX = 16;
const HEX_PREFIX = "#x";
const PLAN_MAX_TOKENS = 16000;
const DEC_RADIX = 10;

export function decode(s: string): string {
  return s.replace(ENTITY_RE, (_m, e: string) => {
    if (!e.startsWith("#")) return ENTITIES[e.toLowerCase()] ?? _m;
    const hex = e.toLowerCase().startsWith(HEX_PREFIX);
    return String.fromCodePoint(parseInt(e.slice(hex ? HEX_PREFIX.length : 1), hex ? HEX_RADIX : DEC_RADIX));
  });
}

export function esc(s: string): string {
  return s.replace(XML_SPECIAL_RE, (c) => ESCAPES[c]);
}

const noBody = () => new Error("This Word file has no document body.");

/** The text of each paragraph in a .docx, in order. */
export async function docxParagraphs(data: Buffer): Promise<string[]> {
  return (await readDocx(data)).paragraphs;
}

// Parts of a Word file beside the body. Matches "word/header2.xml" and "word/footnotes.xml"; rejects "word/document.xml".
// https://regex101.com/?regex=%5Eword%5C%2F(header%7Cfooter%7Cfootnotes%7Cendnotes)%5Cd*%5C.xml%24&flags=g&testString=word%2Fheader2.xml
const SIDE_PART = /^word\/(header|footer|footnotes|endnotes)\d*\.xml$/;
const SIDE_LABEL: Record<string, string> = { header: "header", footer: "footer", footnotes: "footnote", endnotes: "endnote" };
// A letter in any language. Matches "a" and "é"; rejects "3" and " - ".
// https://regex101.com/?regex=%5Cp%7BL%7D&flags=u&testString=Page%203
const LETTER = /\p{L}/u;
// What a header or footer says when it only numbers the pages. Matches "Page 3 of 10"; rejects "Page 3 Confidential".
// https://regex101.com/?regex=%5E%5B%5Cs%5Cd.%7C%E2%80%93-%5D*(%3F%3Apage%5Cb)%3F%5B%5Cs%5Cd.%7C%E2%80%93-%5D*(%3F%3Aof%5Cb)%3F%5B%5Cs%5Cd.%7C%E2%80%93-%5D*%24&flags=i&testString=Page%203%20of%2010
const PAGE_NUMBER = /^[\s\d.|–-]*(?:page\b)?[\s\d.|–-]*(?:of\b)?[\s\d.|–-]*$/i;

/** Count the headers, footers and notes that have words. They are not part of the paragraphs. */
async function sideText(zip: JSZip, found: Unread): Promise<void> {
  const said = new Set<string>();
  for (const path of Object.keys(zip.files).sort()) {
    const label = SIDE_LABEL[SIDE_PART.exec(path)?.[1] ?? ""];
    const xml = label ? await zip.file(path)?.async("string") : null;
    if (!xml) continue;
    const doc = openXml(xml);
    const texts = paragraphsOf(doc).map((p) => textOf(p).trim()).filter((t) => LETTER.test(t));
    const notes = label === "footnote" || label === "endnote";
    const real = notes ? texts : texts.filter((t) => !PAGE_NUMBER.test(t));
    // Word keeps the same header once for each section, so a repeat counts once.
    const key = `${label}:${real.join("\n")}`;
    if (!real.length || said.has(key)) continue;
    said.add(key);
    const n = notes ? kidsWithText(doc) : 1;
    found.set(label, (found.get(label) ?? 0) + n);
  }
}

const kidsWithText = (doc: Document) => Array.from({ length: doc.documentElement.childNodes.length }, (_, i) => doc.documentElement.childNodes[i]).filter((n) => LETTER.test(n.textContent ?? "")).length;

const amount = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** One sentence on what was not read, or "" when everything was. */
function unreadNote(found: Unread): string {
  const parts = Array.from(found, ([word, n]) => amount(n, word));
  if (!parts.length) return "";
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return `Whitlock didn't read everything in this file. It left out ${list}. Please check those yourself.`;
}

/** The paragraphs of a .docx, and a note when the file has something in it that Whitlock can't read. */
export async function readDocx(data: Buffer): Promise<{ paragraphs: string[]; labels: string[]; unread: string }> {
  const zip = await JSZip.loadAsync(data);
  const xml = await zip.file(DOC_PATH)?.async("string");
  if (!xml) throw noBody();
  const doc = openXml(xml);
  const found: Unread = new Map();
  unreadIn(doc, found);
  await sideText(zip, found);
  // The numbers Word writes by itself, such as "3.2". Without them the AI cannot tell which clause is Section 3.2.
  const labels = (await readWord(data)).blocks.map((b) => b.label);
  return { paragraphs: paragraphsOf(doc).map(textOf), labels, unread: unreadNote(found) };
}

// ---------------------------------------------------------------------------
// Writing tracked changes
// ---------------------------------------------------------------------------

/** Shrink an edit to the words that change, so "net 30 days" → "net 45 days" only marks "30" → "45". */
function narrow(find: string, replace: string): { start: number; end: number; insert: string } {
  const max = Math.min(find.length, replace.length);
  const rawPrefix = Array.from({ length: max }).findIndex((_, i) => find[i] !== replace[i]);
  const prefix = rawPrefix < 0 ? max : rawPrefix;
  const rawSuffix = Array.from({ length: max - prefix }).findIndex((_, i) => find[find.length - 1 - i] !== replace[replace.length - 1 - i]);
  const suffix = rawSuffix < 0 ? max - prefix : rawSuffix;
  // Back up to whole words so the change reads cleanly in Word.
  // Words added at the very end or start leave the old text alone.
  const addsAfter = prefix === find.length && (replace[prefix] ?? " ").trim() === "";
  const wordStart = prefix ? find.lastIndexOf(" ", prefix - 1) + 1 : 0;
  const start = addsAfter ? prefix : wordStart;
  const tailStart = find.length - suffix;
  const addsBefore = !tailStart && (replace[replace.length - suffix - 1] ?? " ").trim() === "";
  const tailIsWords = !suffix || addsBefore || find[tailStart - 1] === " " || find[tailStart] === " ";
  const endGap = find.slice(tailStart).indexOf(" ");
  const partialTail = endGap < 0 ? 0 : suffix - endGap;
  const keepTail = tailIsWords ? suffix : partialTail;
  const end = find.length - keepTail;
  return { start, end, insert: replace.slice(start, replace.length - keepTail) };
}

function commentXml(id: number, reason: string, date: string): string {
  return `<w:comment w:id="${id}" w:author="${AUTHOR}" w:initials="${INITIALS}" w:date="${date}"><w:p><w:r><w:t xml:space="preserve">${esc(reason)}</w:t></w:r></w:p></w:comment>`;
}

// The milliseconds at the end of an ISO time, which Word dates leave out. In "2026-12-19T10:00:00.123Z" it matches ".123Z"; rejects "10:00:00Z".
// Test: https://regex101.com/?flavor=javascript&regex=%5C.%5Cd%7B3%7DZ%24&testString=2026-12-19T10%3A00%3A00.123Z
const MILLIS_RE = /\.\d{3}Z$/;

function wordDate(d: Date): string {
  return d.toISOString().replace(MILLIS_RE, "Z");
}

function maxId(xml: string): number {
  return Array.from(xml.matchAll(WID_RE), (m) => Number(m[1])).reduce((a, b) => Math.max(a, b), 0);
}

/** Where the edits so far changed a paragraph, in places of its first text. `grew` is how much longer it got. */
type Spot = Change & { grew: number };

/** Two changes clash when one sits in text the other takes out, or when they are the same. */
const clashes = (a: Change, b: Change) => (a.start < b.end && b.start < a.end) || (a.start === b.start && a.end === b.end && a.insert === b.insert);

/**
 * Write the edits into a .docx as tracked changes with comments.
 * Returns the new file and, for each edit, whether it was applied and why not.
 */
export async function applyRedline(data: Buffer, edits: Edit[]): Promise<{ file: Buffer; applied: boolean[]; why: (Why | null)[] }> {
  const zip = await JSZip.loadAsync(data);
  const docXml = await zip.file(DOC_PATH)?.async("string");
  if (!docXml) throw noBody();
  const oldComments = (await zip.file(COMMENTS_PATH)?.async("string")) ?? "";
  const date = wordDate(new Date());
  const ids = { revision: Math.max(REVISION_ID_BASE, maxId(docXml) + 1), comment: Math.max(COMMENT_ID_BASE, maxId(oldComments) + 1) };

  const doc = openXml(docXml);
  const nodes = paragraphsOf(doc);
  const texts = nodes.map(textOf);
  const spots = new Map<number, Spot[]>();
  const comments: string[] = [];

  const why = edits.map((edit): Why | null => {
    const at = placeFind(texts, edit.find, edit.paragraph);
    if (at.why) return at.why;
    const n = narrow(at.find, cleanInsert(edit.replace));
    if (n.start === n.end && !n.insert) return "same";
    const from = texts[at.paragraph].indexOf(at.find);
    const change: Change = { start: from + n.start, end: from + n.end, insert: n.insert };
    const earlier = spots.get(at.paragraph) ?? [];
    if (earlier.some((s) => clashes(s, change))) return "overlap";
    const moved = earlier.filter((s) => s.end <= change.start).reduce((sum, s) => sum + s.grew, 0);
    const refusal = writeChange(nodes[at.paragraph], { ...change, start: change.start + moved, end: change.end + moved }, { author: AUTHOR, date, revision: () => ids.revision++, comment: ids.comment });
    if (refusal) return refusal;
    spots.set(at.paragraph, [...earlier, { ...change, grew: change.insert.length - (change.end - change.start) }]);
    comments.push(commentXml(ids.comment++, cleanInsert(edit.reason) || "Edit by Whitlock", date));
    return null;
  });

  if (comments.length) {
    zip.file(DOC_PATH, closeXml(doc));
    await addComments(zip, oldComments, comments);
  }
  const file = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return { file, applied: why.map((w) => !w), why };
}

async function addComments(zip: JSZip, oldComments: string, comments: string[]): Promise<void> {
  const close = oldComments.lastIndexOf("</w:comments>");
  if (close >= 0) {
    zip.file(COMMENTS_PATH, oldComments.slice(0, close) + comments.join("") + oldComments.slice(close));
    return;
  }
  zip.file(COMMENTS_PATH, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:comments xmlns:w="${W_NS}">${comments.join("")}</w:comments>`);
  const rels = (await zip.file(RELS_PATH)?.async("string")) ?? "";
  if (rels && !rels.includes(COMMENTS_REL)) {
    zip.file(RELS_PATH, rels.replace("</Relationships>", `<Relationship Id="rIdWhitlockComments" Type="${COMMENTS_REL}" Target="comments.xml"/></Relationships>`));
  }
  const types = (await zip.file(TYPES_PATH)?.async("string")) ?? "";
  if (types && !types.includes("/word/comments.xml")) {
    zip.file(TYPES_PATH, types.replace("</Types>", `<Override PartName="/word/comments.xml" ContentType="${COMMENTS_TYPE}"/></Types>`));
  }
}

// ---------------------------------------------------------------------------
// Planning the edits with Claude
// ---------------------------------------------------------------------------

const PlanSchema = z.object({
  edits: z
    .array(
      z.object({
        n: z.number().int().describe("The n of the paragraph the text is in."),
        find: z.string().describe("Exact text copied from ONE paragraph, long enough to be unique (a phrase or a sentence)."),
        replace: z.string().describe("The new text for that span. Empty string to delete it."),
        reason: z.string().describe("One short sentence a lawyer would put in a margin comment."),
      }),
    )
    .describe("The edits, in document order."),
});

/** Ask Claude for a list of edits. Each is checked against the paragraphs. */
export async function planRedline(instructions: string, filename: string, paragraphs: string[], labels: string[] = []): Promise<PlannedEdit[]> {
  const edits = aiMode() === "demo" ? demoPlan(paragraphs) : await claudePlan(instructions, filename, paragraphs, labels);
  return edits.map((e) => plannedEdit(paragraphs, e));
}

/** Match an edit to the file's own text (curly quotes, long dashes, extra spaces) and to its paragraph. */
export function plannedEdit(paragraphs: string[], e: Edit): PlannedEdit {
  const first = placeFind(paragraphs, e.find, e.paragraph);
  // The AI may copy the number in front of a clause, which Word writes by itself and is not in the text.
  const bare = first.why === "missing" ? withoutNumber(e) : null;
  const at = bare ? placeFind(paragraphs, bare.find, e.paragraph) : first;
  const replace = bare && !at.why ? bare.replace : e.replace;
  return { find: at.find, replace, reason: e.reason, ...(at.why ? { found: false, why: at.why } : { found: true, paragraph: at.paragraph }) };
}

/** The document as numbered paragraphs, in parts of up to `max` characters. Every paragraph is in one part. */
export function numberedParts(paragraphs: string[], max: number, labels: string[] = []): string[] {
  const lines = paragraphs.map((p, i) => ({ p, i })).filter(({ p }) => p.trim()).map(({ p, i }) => `<p n="${i + 1}"${numberTag(labels[i])}>${asData(p)}</p>`);
  const parts = lines.reduce<{ lines: string[]; size: number }[]>((done, line) => {
    const last = done[done.length - 1];
    if (!last || last.size + line.length + 1 > max) done.push({ lines: [line], size: line.length + 1 });
    else {
      last.lines.push(line);
      last.size += line.length + 1;
    }
    return done;
  }, []);
  return parts.map((p) => p.lines.join("\n"));
}

const partNote = (n: number, of: number) => `This is part ${n} of ${of} of a long document. Only edit text in this part, and don't add a clause just because it is not here.\n\n`;

/** Plan a long document one part at a time, so its last pages are read too. */
async function claudePlan(instructions: string, filename: string, paragraphs: string[], labels: string[]): Promise<Edit[]> {
  const parts = numberedParts(paragraphs, MAX_PROMPT_CHARS, labels);
  return (await Promise.all(parts.map((part, i) => planPart(`${parts.length > 1 ? partNote(i + 1, parts.length) : ""}Instructions: ${instructions}`, filename, part)))).flat();
}

async function planPart(ask: string, filename: string, numbered: string): Promise<Edit[]> {
  try {
    await guardUsage();
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: PLAN_MAX_TOKENS,
      output_config: { effort: "high", format: betaZodOutputFormat(PlanSchema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: await withFirm(
        "You are a careful transactional lawyer marking up a document. Propose precise edits that carry out the user's instructions. " +
        "Each edit's `find` must be copied character for character from a single paragraph and must be unique in the document. " +
        "Keep each edit as small as it can be while still clear. Do not rewrite text that does not need to change. " +
        "A `number` on a paragraph is its automatic clause number. It tells you which Section it is, and it is not part of the text."),
      messages: [{ role: "user", content: `<document name="${escapeAttr(filename)}">\n${numbered}\n</document>\n\n${ask}` }],
    });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    if (!res.parsed_output) throw new AiError("The AI did not return a valid list of edits.");
    return res.parsed_output.edits.map(({ n, ...e }) => ({ ...e, paragraph: n - 1 }));
  } catch (err) {
    friendly(err);
  }
}

function demoPlan(paragraphs: string[]): Edit[] {
  const at = paragraphs.findIndex((p) => SHALL_RE.test(p));
  if (at < 0) return [];
  const para = paragraphs[at];
  const sentence = (para.match(SENTENCE_RE) ?? [para]).find((s) => SHALL_RE.test(s))?.trim() ?? para;
  const find = sentence.slice(0, DEMO_PARAGRAPH_CHARS);
  return [{ find, paragraph: at, replace: find.replace(SHALL_RE, "will"), reason: "Demo mode: plain-English wording. With an API key, Whitlock follows your instructions." }];
}
