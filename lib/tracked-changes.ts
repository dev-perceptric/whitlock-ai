import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import JSZip from "jszip";
import { BAD_REQUEST, HttpError } from "./errors";
import { checkUnpacked } from "./office-text";

// Tracked changes that are already in a Word file. Word stores each one as many small
// marks: on words, on the end of a paragraph, on a table row, on formatting. We join the
// marks a person made in one go into one change, and accept or reject them together.

export type TrackedChange = {
  id: string;
  kind: "text" | "row" | "move" | "format";
  author: string;
  date: string;
  removed: string;
  added: string;
  /** The words just before and after it, in the same paragraph. */
  before: string;
  after: string;
};
export type Decision = { id: string; accept: boolean };

type Way = "add" | "remove" | "format";
/** One mark in the file. `place` says what it sits on. */
type Op = { el: Element; way: Way; place: "run" | "mark" | "row" | "format" };
type Group = Omit<TrackedChange, "id"> & { ops: Op[]; last: Way; moves: string[] };

const NEAR_CHARS = 60;
// Body, headers, footers and notes. Matches "word/document.xml", "word/header2.xml"; rejects "word/styles.xml".
// https://regex101.com/?regex=%5Eword%5C%2F(document%7Cheader%5Cd*%7Cfooter%5Cd*%7Cfootnotes%7Cendnotes)%5C.xml%24&flags=g&testString=word%2Fheader2.xml
const PART = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
const WAY: Record<string, Way> = { ins: "add", moveTo: "add", del: "remove", moveFrom: "remove" };
/** Bookmarks and comment ranges can sit inside deleted text, and other places in the file point at them. */
const ANCHORS = new Set(["bookmarkStart", "bookmarkEnd", "commentRangeStart", "commentRangeEnd"]);
/** Parts of a property block that its "old version" does not list. */
const NOT_IN_OLD = new Set(["rPr", "sectPr", "ins", "del", "moveFrom", "moveTo", "headerReference", "footerReference"]);
const RANGE_MARKS = ["moveFromRangeStart", "moveFromRangeEnd", "moveToRangeStart", "moveToRangeEnd"];

const kids = (el: Node): Element[] => Array.from({ length: el.childNodes.length }, (_, i) => el.childNodes[i]).filter((n): n is Element => n.nodeType === 1);
const child = (el: Element | undefined, name: string) => (el ? kids(el).find((k) => k.localName === name) : undefined);
const attr = (el: Element, name: string) => el.getAttribute(`w:${name}`) ?? "";
const all = (root: Document, name: string): Element[] => {
  const list = root.getElementsByTagName(`w:${name}`);
  return Array.from({ length: list.length }, (_, i) => list[i]);
};

/** Reads one part of the file in order and groups its marks. */
class Reader {
  groups: Group[] = [];
  /** The change that the next mark may join. Closed by any unchanged words. */
  private open: Group | null = null;
  private row: Group | null = null;
  /** Changes still waiting for the words after them. */
  private waiting: Group[] = [];
  private said = "";
  private moving: Record<Way, string> = { add: "", remove: "", format: "" };

  read(el: Element): void {
    kids(el).forEach((k) => this.one(k));
  }

  private one(el: Element): void {
    const name = el.localName ?? "";
    if (name === "Fallback") return;
    if (name === "p") return this.paragraph(el);
    if (name === "tr") return this.tableRow(el);
    if (name === "r") return this.words(el, null);
    if (name === "moveFromRangeStart") this.moving.remove = attr(el, "name");
    else if (name === "moveToRangeStart") this.moving.add = attr(el, "name");
    else if (name === "moveFromRangeEnd") this.moving.remove = "";
    else if (name === "moveToRangeEnd") this.moving.add = "";
    else if (WAY[name]) this.changed(el, this.join({ el, way: WAY[name], place: "run" }));
    else if (name.endsWith("Change")) this.join({ el, way: "format", place: "format" });
    else this.read(el);
  }

  private changed(el: Element, group: Group): void {
    kids(el).forEach((k) => {
      if (k.localName !== "r") return this.one(k);
      this.words(k, group);
    });
  }

  private paragraph(p: Element): void {
    const pPr = child(p, "pPr");
    this.said = "";
    kids(p).forEach((k) => k !== pPr && this.one(k));
    if (pPr) kids(pPr).forEach((k) => k.localName !== "rPr" && this.one(k));
    const marks = kids(child(pPr, "rPr") ?? p.ownerDocument.createElement("none")).filter((k) => WAY[k.localName ?? ""]);
    const joined = marks.map((el) => this.join({ el, way: WAY[el.localName ?? ""], place: "mark" }));
    joined.forEach((g) => this.write(g, g.last, "\n"));
    if (!joined.length) this.open = null;
    this.waiting = [];
  }

  private tableRow(tr: Element): void {
    const mark = kids(child(tr, "trPr") ?? tr.ownerDocument.createElement("none")).find((k) => WAY[k.localName ?? ""]);
    const was = this.row;
    if (mark) {
      this.row = this.open = this.join({ el: mark, way: WAY[mark.localName ?? ""], place: "row" });
      this.row.kind = "row";
    } else this.open = null;
    kids(tr).forEach((k) => (k.localName === "trPr" ? kids(k).forEach((x) => x !== mark && this.one(x)) : this.one(k)));
    this.row = was;
    if (!mark) this.open = null;
  }

  private words(r: Element, group: Group | null): void {
    const text = kids(r).map((k) => (["t", "delText"].includes(k.localName ?? "") ? k.textContent : ["tab", "br"].includes(k.localName ?? "") ? " " : "")).join("");
    if (group) this.write(group, group.last, text);
    else if (this.row && text) this.write(this.row, this.row.last, text);
    else if (text) {
      this.waiting.forEach((g) => (g.after = (g.after + text).slice(0, NEAR_CHARS)));
      this.said += text;
      this.open = null;
    }
    const change = child(child(r, "rPr"), "rPrChange");
    if (change) this.join({ el: change, way: "format", place: "format" }, text);
    // Text boxes hold paragraphs of their own.
    kids(r).filter((k) => ["pict", "drawing", "AlternateContent", "object"].includes(k.localName ?? "")).forEach((k) => this.box(k));
  }

  /** Read a text box without mixing its words into the paragraph around it. */
  private box(el: Element): void {
    const inner = new Reader();
    inner.read(el);
    this.groups.push(...inner.groups);
  }

  private write(g: Group, way: Way, text: string): void {
    if (way === "add") {
      g.added += text;
      this.said += text;
    } else if (way === "remove") g.removed += text;
  }

  /** Add a mark to the change it belongs to, or start a new one. */
  private join(op: Op, text = ""): Group {
    const author = attr(op.el, "author");
    const move = op.el.localName?.startsWith("move") ? this.moving[op.way] : "";
    const moved = move ? this.groups.find((g) => g.moves.includes(move)) : undefined;
    const fits = (g: Group | null): g is Group => !!g && g.author === author && !g.moves.length === !move;
    if (op.way === "format") {
      // Formatting goes with the change around it, or with the formatting change just before it.
      const last = this.groups.at(-1);
      const g = fits(this.open) ? this.open : last?.kind === "format" && last.author === author && this.waiting.includes(last) ? last : this.start(op, author);
      g.ops.push(op);
      if (g.kind === "format") g.added += text;
      return g;
    }
    const inRow = this.row && this.row.author === author && this.row.last === op.way ? this.row : null;
    const open = fits(this.open) && this.open.kind !== "format" ? this.open : null;
    const swaps = open && open.last !== op.way && new Set(open.ops.map((o) => o.way)).size > 1;
    const g = moved ?? inRow ?? (open && !swaps && !nested(op.el, open) ? open : this.start(op, author, move));
    if (move && !g.moves.includes(move)) g.moves.push(move);
    g.ops.push(op);
    g.last = op.way;
    this.open = g;
    return g;
  }

  private start(op: Op, author: string, move = ""): Group {
    const g: Group = {
      kind: op.way === "format" ? "format" : move ? "move" : "text",
      author,
      date: attr(op.el, "date"),
      removed: "",
      added: "",
      before: this.said.slice(-NEAR_CHARS),
      after: "",
      ops: [],
      last: op.way,
      moves: move ? [move] : [],
    };
    this.groups.push(g);
    this.waiting.push(g);
    return g;
  }
}

/** A deletion inside someone's insertion is a change of its own. */
const nested = (el: Element, g: Group) => g.ops.some((o) => o.place === "run" && o.el === el.parentNode);

type Part = { path: string; doc: Document; groups: Group[] };

async function open(file: Buffer): Promise<{ zip: JSZip; parts: Part[] }> {
  const zip = await JSZip.loadAsync(file);
  checkUnpacked(zip);
  const paths = Object.keys(zip.files).filter((n) => PART.test(n)).sort((a, b) => Number(b === "word/document.xml") - Number(a === "word/document.xml") || a.localeCompare(b));
  const parts = await Promise.all(
    paths.map(async (path) => {
      const doc = new DOMParser().parseFromString((await zip.file(path)?.async("string")) ?? "", "text/xml") as unknown as Document;
      const reader = new Reader();
      reader.read(doc as unknown as Element);
      return { path, doc, groups: reader.groups };
    }),
  );
  return { zip, parts };
}

/** Cut the words around a change at a space, so no word is left in half. */
const nearBefore = (t: string) => (t.length < NEAR_CHARS ? t : `… ${t.slice(t.indexOf(" ") + 1)}`);
const nearAfter = (t: string) => (t.length < NEAR_CHARS ? t : `${t.slice(0, t.lastIndexOf(" "))} …`);

const idOf = (path: string, i: number) => `${path.slice("word/".length, -".xml".length)}:${i}`;

/** Every tracked change in a Word file, in reading order. */
export async function trackedChanges(file: Buffer): Promise<{ changes: TrackedChange[] }> {
  const { parts } = await open(file);
  const changes = parts.flatMap((part) => part.groups.map(({ ops: _o, last: _l, moves: _m, ...c }, i) => ({ id: idOf(part.path, i), ...c, added: tidy(c.added), removed: tidy(c.removed), before: nearBefore(c.before), after: nearAfter(c.after) })));
  return { changes };
}

// The line breaks at the end of a whole paragraph. Matches the break at the end of "New clause.\n"; rejects "a b ".
// https://regex101.com/?regex=%5Cn%2B%24&flags=g&testString=New%20clause.%0A
const tidy = (text: string) => text.replace(/\n+$/, "");

/** Accept or reject the picked changes. The others stay tracked. */
export async function settleChanges(file: Buffer, decisions: Decision[]): Promise<{ file: Buffer; settled: number }> {
  const { zip, parts } = await open(file);
  const accept = new Map(decisions.map((d) => [d.id, d.accept]));
  const known = new Set(parts.flatMap((part) => part.groups.map((_, i) => idOf(part.path, i))));
  if (!accept.size || decisions.some((d) => !known.has(d.id))) throw new HttpError(BAD_REQUEST, "This file has changed. Please open it again.");
  parts.forEach((part) => {
    const picked = part.groups.map((g, i) => ({ g, yes: accept.get(idOf(part.path, i)) })).filter((x): x is { g: Group; yes: boolean } => x.yes !== undefined);
    if (!picked.length) return;
    const ops = picked.flatMap(({ g, yes }) => g.ops.map((op) => ({ ...op, yes, stays: op.way === "add" ? yes : !yes })));
    ops.filter((o) => o.place === "format").forEach((o) => settleFormat(o.el, o.yes));
    ops.filter((o) => o.place === "run").forEach((o) => (o.stays ? unwrap(o.el, o.way === "remove") : removeKeepingAnchors(o.el)));
    ops.filter((o) => o.place === "row").forEach((o) => (o.stays ? drop(o.el) : removeRow(o.el.parentNode?.parentNode as Element | null)));
    // From the end, so paragraphs that join in a chain keep their order.
    ops.filter((o) => o.place === "mark").reverse().forEach((o) => (o.stays ? drop(o.el) : joinNext(o.el)));
    const names = new Set(picked.flatMap(({ g }) => g.moves));
    if (names.size) dropMoveRanges(part.doc, names);
    zip.file(part.path, new XMLSerializer().serializeToString(part.doc as never));
  });
  return { file: await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }), settled: accept.size };
}

const drop = (el: Node) => el.parentNode?.removeChild(el);

/** Take the mark away and keep the words. Deleted words get their normal tags back. */
function unwrap(el: Element, wasDeleted: boolean): void {
  const parent = el.parentNode;
  if (!parent) return;
  if (wasDeleted) restoreText(el);
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  parent.removeChild(el);
}

function restoreText(el: Element): void {
  kids(el).forEach((k) => {
    const to = k.localName === "delText" ? "w:t" : k.localName === "delInstrText" ? "w:instrText" : "";
    if (!to) return restoreText(k);
    const fresh = k.ownerDocument.createElementNS(k.namespaceURI, to);
    fresh.setAttribute("xml:space", "preserve");
    while (k.firstChild) fresh.appendChild(k.firstChild);
    k.parentNode?.replaceChild(fresh, k);
  });
}

function removeKeepingAnchors(el: Element): void {
  const parent = el.parentNode;
  if (!parent) return;
  kids(el).filter((k) => ANCHORS.has(k.localName ?? "")).forEach((k) => parent.insertBefore(k, el));
  parent.removeChild(el);
}

function removeRow(tr: Element | null): void {
  const table = tr?.parentNode;
  if (!tr || !table) return;
  table.removeChild(tr);
  if (!kids(table).some((k) => ["tr", "sdt", "customXml"].includes(k.localName ?? ""))) drop(table);
}

/** Remove the break after a paragraph, so its words join the next one, as Word does. */
function joinNext(mark: Element): void {
  const p = mark.parentNode?.parentNode?.parentNode as Element | null;
  drop(mark);
  if (!p?.parentNode) return;
  const words = kids(p).filter((k) => k.localName !== "pPr");
  const around = kids(p.parentNode);
  const next = around.slice(around.indexOf(p) + 1).find((k) => !ANCHORS.has(k.localName ?? "") && !RANGE_MARKS.includes(k.localName ?? ""));
  if (next?.localName !== "p") {
    // Nothing to join. An empty paragraph can go, as long as it is not the only one or the last in a table cell.
    if (!words.length && next && next.localName !== "sectPr") drop(p);
    return;
  }
  const at = child(next, "pPr")?.nextSibling ?? (child(next, "pPr") ? null : next.firstChild);
  words.forEach((w) => next.insertBefore(w, at));
  drop(p);
}

/** Accept keeps the new formatting. Reject puts the old one back. */
function settleFormat(change: Element, yes: boolean): void {
  const props = change.parentNode as Element | null;
  if (!props) return;
  const old = kids(change)[0];
  drop(change);
  if (yes) return;
  const keep = kids(props).filter((k) => NOT_IN_OLD.has(k.localName ?? ""));
  kids(props).filter((k) => !keep.includes(k)).forEach(drop);
  // Word wants the kept parts last in a paragraph's or row's properties, and first in the others.
  const first = ["pPr", "trPr"].includes(props.localName ?? "") ? (keep[0] ?? null) : null;
  if (old) kids(old).forEach((k) => props.insertBefore(k, first));
}

function dropMoveRanges(doc: Document, names: Set<string>): void {
  (["moveFromRange", "moveToRange"] as const).forEach((range) => {
    const starts = all(doc, `${range}Start`).filter((s) => names.has(attr(s, "name")));
    const ids = new Set(starts.map((s) => attr(s, "id")));
    all(doc, `${range}End`).filter((e) => ids.has(attr(e, "id"))).forEach(drop);
    starts.forEach(drop);
  });
}
