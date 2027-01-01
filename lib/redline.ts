import "server-only";
import JSZip from "jszip";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { escapeAttr, asData, aiMode, AiError, checkStop, claude, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { guardUsage, trackUsage } from "./usage";
import { snapFind } from "./textmatch";
import { withFirm } from "./firm-profile";

// Redlines: Claude proposes edits as {find, replace, reason}. We write each
// edit into the Word file as a real tracked change (w:del + w:ins by
// "Whitlock") with the reason as a Word comment, so the lawyer can accept or
// reject it in Word. An edit must match text inside one paragraph exactly.

export type Edit = { find: string; replace: string; reason: string };
export type PlannedEdit = Edit & { found: boolean };

const AUTHOR = "Whitlock";
const INITIALS = "W";
// Revision and comment ids only need to be unique in the file. These start high
// so they do not clash with ids the file already has.
const REVISION_ID_BASE = 90_000;
const COMMENT_ID_BASE = 80_000;
/** Most edits for one part of a document. */
const MAX_EDITS = 40;
const MAX_PROMPT_CHARS = 300_000;
const DEMO_PARAGRAPH_CHARS = 300;

const DOC_PATH = "word/document.xml";
const COMMENTS_PATH = "word/comments.xml";
const RELS_PATH = "word/_rels/document.xml.rels";
const TYPES_PATH = "[Content_Types].xml";
const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const COMMENTS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments";
const COMMENTS_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml";
const TEXT_RUN_TAGS = new Set(["w:rPr", "w:t", "w:lastRenderedPageBreak"]);
const PPR_TAG = "w:pPr";
const RUN_TAG = "w:r";

// ---------------------------------------------------------------------------
// A tiny XML splitter: enough to walk paragraphs and runs.
// ---------------------------------------------------------------------------

// One tag: opening, closing or self-closing. In `<w:t xml:space="preserve">` it captures "", "w:t", "" ;
// in `</w:r>` it captures "/", "w:r"; in `<w:tab/>` it captures "", "w:tab", "/". Rejects plain text like "a < b".
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%3C%28%5C%2F%3F%29%28%5B%5Cw%3A.-%5D%2B%29%28%3F%3A%5Cs%5B%5E%3E%5D%2A%3F%29%3F%28%5C%2F%3F%29%3E&testString=%3Cw%3At%20xml%3Aspace%3D%22preserve%22%3Ea%3C%2Fw%3At%3E%3Cw%3Atab%2F%3E%3C%2Fw%3Ar%3E
const TAG_RE = /<(\/?)([\w:.-]+)(?:\s[^>]*?)?(\/?)>/g;
// A whole paragraph. Matches `<w:p w:rsidR="1"><w:r>..</w:r></w:p>` and `<w:p/>`; rejects `<w:pPr>` on its own.
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%3Cw%3Ap%28%3F%3D%5B%5Cs%3E%2F%5D%29%5B%5E%3E%5D%2A%3F%28%3F%3A%5C%2F%3E%7C%3E%5B%5Cs%5CS%5D%2A%3F%3C%5C%2Fw%3Ap%3E%29&testString=%3Cw%3Ap%20w%3ArsidR%3D%221%22%3E%3Cw%3Ar%3E%3Cw%3At%3Ehi%3C%2Fw%3At%3E%3C%2Fw%3Ar%3E%3C%2Fw%3Ap%3E%3Cw%3Ap%2F%3E
export const PARA_RE = /<w:p(?=[\s>/])[^>]*?(?:\/>|>[\s\S]*?<\/w:p>)/g;
// The text inside one w:t element. In `<w:t xml:space="preserve">Term </w:t>` it captures "Term "; rejects `<w:tab/>`.
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%3Cw%3At%28%3F%3A%5Cs%5B%5E%3E%5D%2A%29%3F%3E%28%5B%5Cs%5CS%5D%2A%3F%29%3C%5C%2Fw%3At%3E&testString=%3Cw%3At%20xml%3Aspace%3D%22preserve%22%3ETerm%20%3C%2Fw%3At%3E%3Cw%3Atab%2F%3E
export const WT_RE = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
// The run properties block. In `<w:r><w:rPr><w:b/></w:rPr><w:t>x</w:t></w:r>` it matches `<w:rPr><w:b/></w:rPr>`; rejects `<w:pPr>`.
// Test: https://regex101.com/?flavor=javascript&regex=%3Cw%3ArPr%3E%5B%5Cs%5CS%5D%2A%3F%3C%5C%2Fw%3ArPr%3E&testString=%3Cw%3Ar%3E%3Cw%3ArPr%3E%3Cw%3Ab%2F%3E%3C%2Fw%3ArPr%3E%3Cw%3At%3Ex%3C%2Fw%3At%3E%3C%2Fw%3Ar%3E
const RPR_RE = /<w:rPr>[\s\S]*?<\/w:rPr>/;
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
const REVISIONS_PER_EDIT = 2; // one w:del and one w:ins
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

type XmlNode = { tag: string; xml: string };

/** Split XML into its top-level elements. Text between them is dropped (it is only whitespace in Word XML). */
function topLevel(xml: string): XmlNode[] {
  const out: XmlNode[] = [];
  Array.from(xml.matchAll(TAG_RE)).reduce(
    (acc, m) => {
      const [whole, closing, tag, selfClosing] = m;
      const at = m.index ?? 0;
      if (closing) {
        const depth = acc.depth - 1;
        if (!depth) out.push({ tag: acc.tag, xml: xml.slice(acc.start, at + whole.length) });
        return { ...acc, depth };
      }
      if (selfClosing) {
        if (!acc.depth) out.push({ tag, xml: whole });
        return acc;
      }
      return acc.depth ? { ...acc, depth: acc.depth + 1 } : { depth: 1, start: at, tag };
    },
    { depth: 0, start: 0, tag: "" },
  );
  return out;
}

type Token = { kind: "run"; rPr: string; text: string } | { kind: "other"; tag: string; xml: string };

function innerOf(xml: string): { open: string; inner: string } {
  const end = xml.indexOf(">");
  if (xml[end - 1] === "/") return { open: xml.slice(0, end - 1) + ">", inner: "" };
  return { open: xml.slice(0, end + 1), inner: xml.slice(end + 1, xml.lastIndexOf("</")) };
}

function tokenize(paraXml: string): Token[] {
  return topLevel(innerOf(paraXml).inner).map((node): Token => {
    if (node.tag !== RUN_TAG) return { kind: "other", tag: node.tag, xml: node.xml };
    const kids = topLevel(innerOf(node.xml).inner);
    if (!kids.every((k) => TEXT_RUN_TAGS.has(k.tag))) return { kind: "other", tag: node.tag, xml: node.xml };
    const text = Array.from(node.xml.matchAll(WT_RE), (m) => decode(m[1])).join("");
    return { kind: "run", rPr: RPR_RE.exec(node.xml)?.[0] ?? "", text };
  });
}

function paragraphText(paraXml: string): string {
  return tokenize(paraXml)
    .map((t) => (t.kind === "run" ? t.text : ""))
    .join("");
}

/** The text of each paragraph in a .docx, in order. */
export async function docxParagraphs(data: Buffer): Promise<string[]> {
  const zip = await JSZip.loadAsync(data);
  const xml = await zip.file(DOC_PATH)?.async("string");
  if (!xml) throw new Error("This Word file has no document body.");
  return Array.from(xml.matchAll(PARA_RE), (m) => paragraphText(m[0]));
}

// ---------------------------------------------------------------------------
// Writing tracked changes
// ---------------------------------------------------------------------------

function textRun(rPr: string, text: string): string {
  return `<w:r>${rPr}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

function delRun(rPr: string, text: string): string {
  return `<w:r>${rPr}<w:delText xml:space="preserve">${esc(text)}</w:delText></w:r>`;
}

/** Shrink an edit to the words that change, so "net 30 days" → "net 45 days" only marks "30" → "45". */
function narrow(find: string, replace: string): { start: number; end: number; insert: string } {
  const max = Math.min(find.length, replace.length);
  const rawPrefix = Array.from({ length: max }).findIndex((_, i) => find[i] !== replace[i]);
  const prefix = rawPrefix < 0 ? max : rawPrefix;
  const rawSuffix = Array.from({ length: max - prefix }).findIndex((_, i) => find[find.length - 1 - i] !== replace[replace.length - 1 - i]);
  const suffix = rawSuffix < 0 ? max - prefix : rawSuffix;
  // Back up to whole words so the change reads cleanly in Word.
  const start = prefix ? find.lastIndexOf(" ", prefix - 1) + 1 : 0;
  const tailStart = find.length - suffix;
  const tailIsWords = !suffix || find[tailStart - 1] === " " || find[tailStart] === " ";
  const endGap = find.slice(tailStart).indexOf(" ");
  const partialTail = endGap < 0 ? 0 : suffix - endGap;
  const keepTail = tailIsWords ? suffix : partialTail;
  const end = find.length - keepTail;
  return { start, end, insert: replace.slice(start, replace.length - keepTail) };
}

type Ids = { revision: number; comment: number; date: string };

/** Apply one edit to one paragraph. Returns the new XML, or null if the text is not in this paragraph. */
function editParagraph(paraXml: string, edit: Edit, ids: Ids): string | null {
  const tokens = tokenize(paraXml);
  const full = tokens.map((t) => (t.kind === "run" ? t.text : "")).join("");
  const at = full.indexOf(edit.find);
  if (at < 0) return null;
  const n = narrow(edit.find, edit.replace);
  const delStart = at + n.start;
  const delEnd = at + n.end;

  type Parts = { head: string[]; pre: string[]; del: string[]; delOthers: string[]; post: string[]; off: number; rPr: string };
  const parts = tokens.reduce<Parts>(
    (acc, t) => {
      if (t.kind === "other") {
        if (t.tag === PPR_TAG) return { ...acc, head: [...acc.head, t.xml] };
        if (acc.off < delStart) return { ...acc, pre: [...acc.pre, t.xml] };
        if (acc.off < delEnd) return { ...acc, delOthers: [...acc.delOthers, t.xml] };
        return { ...acc, post: [...acc.post, t.xml] };
      }
      const len = t.text.length;
      const a = Math.max(0, Math.min(len, delStart - acc.off));
      const b = Math.max(0, Math.min(len, delEnd - acc.off));
      const before = t.text.slice(0, a);
      const mid = t.text.slice(a, b);
      const after = t.text.slice(b);
      // The inserted text takes the formatting of the text it replaces (or the text just before it).
      const touches = acc.off <= delStart && delStart <= acc.off + len;
      return {
        ...acc,
        pre: before ? [...acc.pre, textRun(t.rPr, before)] : acc.pre,
        del: mid ? [...acc.del, delRun(t.rPr, mid)] : acc.del,
        post: after ? [...acc.post, textRun(t.rPr, after)] : acc.post,
        off: acc.off + len,
        rPr: (mid && !acc.del.length) || (touches && !acc.rPr) ? t.rPr : acc.rPr,
      };
    },
    { head: [], pre: [], del: [], delOthers: [], post: [], off: 0, rPr: "" },
  );

  const attrs = (id: number) => `w:id="${id}" w:author="${AUTHOR}" w:date="${ids.date}"`;
  const comment = ids.comment;
  const del = parts.del.length ? `<w:del ${attrs(ids.revision)}>${parts.del.join("")}</w:del>` : "";
  const ins = n.insert ? `<w:ins ${attrs(ids.revision + 1)}><w:r>${parts.rPr}<w:t xml:space="preserve">${esc(n.insert)}</w:t></w:r></w:ins>` : "";
  const body = [
    ...parts.head,
    ...parts.pre,
    `<w:commentRangeStart w:id="${comment}"/>`,
    del,
    ...parts.delOthers,
    ins,
    `<w:commentRangeEnd w:id="${comment}"/><w:r><w:commentReference w:id="${comment}"/></w:r>`,
    ...parts.post,
  ].join("");
  return `${innerOf(paraXml).open}${body}</w:p>`;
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

/**
 * Write the edits into a .docx as tracked changes with comments.
 * Returns the new file and, for each edit, whether it was applied.
 */
export async function applyRedline(data: Buffer, edits: Edit[]): Promise<{ file: Buffer; applied: boolean[] }> {
  const zip = await JSZip.loadAsync(data);
  const docXml = await zip.file(DOC_PATH)?.async("string");
  if (!docXml) throw new Error("This Word file has no document body.");
  const oldComments = (await zip.file(COMMENTS_PATH)?.async("string")) ?? "";
  const date = wordDate(new Date());
  const revisionBase = Math.max(REVISION_ID_BASE, maxId(docXml) + 1);
  const commentBase = Math.max(COMMENT_ID_BASE, maxId(oldComments) + 1);

  type State = { xml: string; applied: boolean[]; comments: string[] };
  const result = edits.reduce<State>(
    (st, edit, i) => {
      const ids: Ids = { revision: revisionBase + i * REVISIONS_PER_EDIT, comment: commentBase + i, date };
      const match = Array.from(st.xml.matchAll(PARA_RE)).find((m) => paragraphText(m[0]).includes(edit.find));
      const next = match ? editParagraph(match[0], edit, ids) : null;
      if (!match || next === null) return { ...st, applied: [...st.applied, false] };
      const at = match.index ?? 0;
      return {
        xml: st.xml.slice(0, at) + next + st.xml.slice(at + match[0].length),
        applied: [...st.applied, true],
        comments: [...st.comments, commentXml(ids.comment, edit.reason || "Edit by Whitlock", date)],
      };
    },
    { xml: docXml, applied: [], comments: [] },
  );

  zip.file(DOC_PATH, result.xml);
  if (result.comments.length) await addComments(zip, oldComments, result.comments);
  const file = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return { file, applied: result.applied };
}

async function addComments(zip: JSZip, oldComments: string, comments: string[]): Promise<void> {
  if (oldComments) {
    const close = oldComments.lastIndexOf("</w:comments>");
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
        find: z.string().describe("Exact text copied from ONE paragraph, long enough to be unique (a phrase or a sentence)."),
        replace: z.string().describe("The new text for that span. Empty string to delete it."),
        reason: z.string().describe("One short sentence a lawyer would put in a margin comment."),
      }),
    )
    .describe("The edits, in document order."),
});

/** Ask Claude for a list of edits. Each is checked against the paragraphs. */
export async function planRedline(instructions: string, filename: string, paragraphs: string[]): Promise<PlannedEdit[]> {
  const edits = aiMode() === "demo" ? demoPlan(paragraphs) : await claudePlan(instructions, filename, paragraphs);
  // Snap each find to the document's own text (curly quotes, long dashes, extra spaces).
  return edits.map((e) => {
    const find = snapFind(paragraphs, e.find);
    return { ...e, find: find ?? e.find, found: !!find };
  });
}

/** The document as numbered paragraphs, in parts of up to `max` characters. Every paragraph is in one part. */
export function numberedParts(paragraphs: string[], max: number): string[] {
  const lines = paragraphs.map((p, i) => ({ p, i })).filter(({ p }) => p.trim()).map(({ p, i }) => `<p n="${i + 1}">${asData(p)}</p>`);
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

/** Plan a long document one part at a time, so its last pages are read too. */
async function claudePlan(instructions: string, filename: string, paragraphs: string[]): Promise<Edit[]> {
  const parts = numberedParts(paragraphs, MAX_PROMPT_CHARS);
  return parts.reduce<Promise<Edit[]>>(async (prev, part, i) => {
    const done = await prev;
    const which = parts.length > 1 ? `This is part ${i + 1} of ${parts.length} of a long document. Only edit text in this part, and don't add a clause just because it is not here.\n\n` : "";
    return [...done, ...(await planPart(`${which}Instructions: ${instructions}`, filename, part)).slice(0, MAX_EDITS)];
  }, Promise.resolve([]));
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
        "Keep each edit as small as it can be while still clear. Do not rewrite text that does not need to change."),
      messages: [{ role: "user", content: `<document name="${escapeAttr(filename)}">\n${numbered}\n</document>\n\n${ask}` }],
    });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    if (!res.parsed_output) throw new AiError("The AI did not return a valid list of edits.");
    return res.parsed_output.edits;
  } catch (err) {
    friendly(err);
  }
}

function demoPlan(paragraphs: string[]): Edit[] {
  const para = paragraphs.find((p) => SHALL_RE.test(p));
  if (!para) return [];
  const sentence = (para.match(SENTENCE_RE) ?? [para]).find((s) => SHALL_RE.test(s))?.trim() ?? para;
  const find = sentence.slice(0, DEMO_PARAGRAPH_CHARS);
  return [{ find, replace: find.replace(SHALL_RE, "will"), reason: "Demo mode: plain-English wording. With an API key, Whitlock follows your instructions." }];
}
