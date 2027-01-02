import "server-only";
import { diffArrays } from "diff";
import JSZip from "jszip";
import { BAD_REQUEST, CONFLICT, HttpError } from "./errors";
import { checkUnpacked } from "./office-text";
import { addParagraph, cleanInsert, closeXml, openXml, paragraphsOf, removeParagraph, textOf, writeChanges, type Change, type Mark } from "./redline-xml";
import { readWord } from "./word-text";

// Writes what a person typed in the reading view into the Word file, as tracked changes in their name.
// Everything is saved or nothing is: a change that can't be made stops the save and says which one.

/** `was` is the paragraph as the person saw it. `text` is what it says now, or null to take the paragraph out. */
export type Typed = { paragraph: number; was: string; text: string | null };
/** New paragraphs that go after this one, in order. */
export type Added = { after: number; texts: string[] };

const DOC_PATH = "word/document.xml";
/** High, so they don't clash with ids in the file. */
const REVISION_BASE = 95_000;
const SHOWN_CHARS = 60;
// A revision or comment id. In `w:id="12"` it captures "12"; rejects `w:idx="3"`.
// https://regex101.com/?regex=w%3Aid%3D%22(%5Cd%2B)%22&flags=g&testString=w%3Aid%3D%2212%22
const ID = /w:id="(\d+)"/g;

// A number with its commas and points, a word, a gap, or one other sign. "$240,000 due" is "$", "240,000", " ", "due".
// https://regex101.com/?regex=%5Cd%5B%5Cd.%2C%5D*%5Cd%7C%5B%5Cp%7BL%7D%5Cp%7BN%7D%5Cp%7BM%7D%5D%2B%7C%5Cs%2B%7C.&flags=gu&testString=%24240%2C000%20due
const WORDS = /\d[\d.,]*\d|[\p{L}\p{N}\p{M}]+|\s+|./gu;
const wordsOf = (s: string): string[] => s.match(WORDS) ?? [];

const short = (s: string) => (s.length > SHOWN_CHARS ? `${s.slice(0, SHOWN_CHARS)}...` : s);

/** What changed between two versions of a paragraph, as small changes. Changes with only a space between them are one. */
export function changesBetween(was: string, now: string): Change[] {
  let at = 0;
  const out: Change[] = [];
  diffArrays(wordsOf(was), wordsOf(now)).forEach((part) => {
    const value = part.value.join("");
    const last = out.at(-1);
    if (part.added) {
      if (last?.end === at) last.insert += value;
      else out.push({ start: at, end: at, insert: value });
      return;
    }
    const end = at + value.length;
    if (part.removed) {
      if (last?.end === at) last.end = end;
      else out.push({ start: at, end, insert: "" });
    }
    at = end;
  });
  return out.reduce<Change[]>((list, c) => {
    const last = list.at(-1);
    const gap = last ? was.slice(last.end, c.start) : "";
    if (last && gap && !gap.trim()) Object.assign(last, { end: c.end, insert: last.insert + gap + c.insert });
    else list.push(c);
    return list;
  }, []);
}

export async function applyTyped(data: Buffer, typed: Typed[], added: Added[], author: string): Promise<Buffer> {
  const zip = await JSZip.loadAsync(data);
  checkUnpacked(zip);
  const xml = await zip.file(DOC_PATH)?.async("string");
  if (!xml) throw new HttpError(BAD_REQUEST, "This Word file has no text to edit.");
  const doc = openXml(xml);
  const nodes = paragraphsOf(doc);
  const { blocks } = await readWord(data);
  const ids = { next: Array.from(xml.matchAll(ID), (m) => Number(m[1])).reduce((a, b) => Math.max(a, b), REVISION_BASE) + 1 };
  const mark: Mark = { author, date: `${new Date().toISOString().slice(0, "2026-12-19T10:00:00".length)}Z`, revision: () => ids.next++, comment: null };

  const nodeAt = (i: number): Element => {
    if (!nodes[i]) throw new HttpError(CONFLICT, "This file has changed since you opened it. Copy your edits, then open it again.");
    return nodes[i];
  };
  const locked = (text: string) => new HttpError(BAD_REQUEST, `"${short(text)}" is in a locked or automatic form field, so Whitlock can't change it. Undo that edit and save again.`);

  typed.forEach((t) => {
    if (textOf(nodeAt(t.paragraph)) !== t.was) throw new HttpError(CONFLICT, "This file has changed since you opened it. Copy your edits, then open it again.");
  });
  typed.forEach((t) => {
    if (t.text !== null && writeChanges(nodes[t.paragraph], changesBetween(t.was, cleanInsert(t.text)), mark)) throw locked(t.was);
  });
  added.forEach(({ after, texts }) => {
    const from = nodeAt(after);
    // A paragraph typed under a heading is body text, so it looks like the next body text.
    const body = blocks[after]?.level ? blocks.slice(after + 1).find((b) => !b.level && !b.cell && b.text.trim()) : undefined;
    const like = body ? nodes[body.i] : from;
    texts.reduce((prev, text) => addParagraph(prev, like, cleanInsert(text), mark), from);
  });
  // From the end, so a paragraph still sees the one after it.
  typed.filter((t) => t.text === null).reverse().forEach((t) => {
    if (removeParagraph(nodes[t.paragraph], mark)) throw locked(t.was);
  });
  zip.file(DOC_PATH, closeXml(doc));
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
