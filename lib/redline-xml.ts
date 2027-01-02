import { DOMParser, XMLSerializer } from "@xmldom/xmldom";

// Reads the paragraphs of a Word file's XML and writes tracked changes into them.
//
// A paragraph's text is what a reader sees: words, tabs and line breaks, inside links, form fields
// and other people's tracked insertions too. Text that is already marked as deleted is left out.
// A text box holds paragraphs of its own, so each of those is an entry of its own.

export type Change = { start: number; end: number; insert: string };
/** Why an edit could not be made, or null when it was. */
export type Refusal = "overlap" | "protected" | null;
export type Mark = { author: string; date: string; revision: () => number; /** The comment to put on the change, or null for none. */ comment: number | null };
/** Something in the file that has no readable text, and how many there are. */
export type Unread = Map<string, number>;

/** One piece of a run: some text, or something with no text such as a picture. */
type Piece = { el: Element; run: Element; start: number; end: number };
/** A field Word fills in, such as a cross-reference: its control pieces and the text it shows. */
type Field = { controls: Piece[]; shown: boolean; start: number; end: number };
type Layout = { text: string; pieces: Piece[]; fields: Field[] };

const ELEMENT = 1;
const SPACE = "preserve";
const TEXT_OF: Record<string, string> = { tab: "\t", ptab: "\t", br: "\n", cr: "\n", noBreakHyphen: "\u2011" };
/** Text marked as deleted, or that is a second copy of something else. */
const SKIPPED = new Set(["del", "moveFrom", "pPr", "rPr", "sdtPr", "sdtEndPr", "Fallback", "txbxContent"]);
const HOLDERS = new Set(["hyperlink", "fldSimple", "sdt"]);
const INSERTED = new Set(["ins", "moveTo"]);
/** The marks of a tracked change, which a copy of some formatting must not carry along. */
const NOT_COPIED = new Set(["rPrChange", "ins", "del", "moveFrom", "moveTo"]);
const CHOSEN = new Set(["dataBinding", "dropDownList", "comboBox", "date", "checkbox"]);
const LOCKED = new Set(["contentLocked", "sdtContentLocked"]);
const UNREAD: Record<string, string> = { drawing: "picture", pict: "picture", object: "embedded object", sym: "symbol", oMath: "equation", altChunk: "embedded file", subDoc: "embedded file", ruby: "ruby text" };
// Characters XML can't hold. Matches "\u0007"; rejects tabs, line breaks and letters.
// https://regex101.com/?regex=%5B%5Cx00-%5Cx08%5Cx0B%5Cx0C%5Cx0E-%5Cx1F%5CuFFFE%5CuFFFF%5D&flags=g&testString=Term%20of%20years
const BAD_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g;
// A line break of any kind. Matches "\r\n", "\r" and "\n"; rejects "\t".
// https://regex101.com/?regex=%5Cr%5Cn%3F&flags=g&testString=a%0Ab
const RETURNS = /\r\n?/g;
// Text with tabs and line breaks kept apart. Splits "a\tb" into "a", "\t", "b".
// https://regex101.com/?regex=(%5B%5Ct%5Cn%5D)&flags=g&testString=a%09b
const BREAKS = /([\t\n])/;

const kids = (el: Node): Element[] => Array.from({ length: el.childNodes.length }, (_, i) => el.childNodes[i]).filter((n): n is Element => n.nodeType === ELEMENT);
const child = (el: Element | undefined, name: string) => (el ? kids(el).find((k) => k.localName === name) : undefined);
const val = (el: Element | undefined) => (el ? (Array.from({ length: el.attributes.length }, (_, i) => el.attributes[i]).find((a) => a.localName === "val")?.value ?? "") : "");
const parent = (n: Node) => n.parentNode as Element;
/** The elements around a node, closest first. */
function around(el: Element): Element[] {
  const up = el.parentNode;
  return up && up.nodeType === ELEMENT ? [up as Element, ...around(up as Element)] : [];
}

/** Word keeps two copies of a newer drawing. The second is for old versions of Word, so we read the first. */
const isSecondCopy = (el: Element) => around(el).some((a) => a.localName === "Fallback");

export const openXml = (xml: string): Document => new DOMParser().parseFromString(xml, "text/xml") as unknown as Document;
export const closeXml = (doc: Document): string => new XMLSerializer().serializeToString(doc as never);

/** Every paragraph, in the order of the file. */
export function paragraphsOf(doc: Document): Element[] {
  const ns = doc.documentElement.namespaceURI;
  const list = doc.getElementsByTagNameNS(ns, "p");
  return Array.from({ length: list.length }, (_, i) => list[i]).filter((p) => !isSecondCopy(p));
}

function layoutOf(p: Element): Layout {
  const ns = p.namespaceURI;
  const out: Layout = { text: "", pieces: [], fields: [] };
  const open: Field[] = [];

  function field(piece: Piece): void {
    const type = Array.from({ length: piece.el.attributes.length }, (_, i) => piece.el.attributes[i]).find((a) => a.localName === "fldCharType")?.value;
    const at = out.text.length;
    if (type === "begin") open.push({ controls: [piece], shown: false, start: at, end: at });
    const last = open[open.length - 1];
    if (!last || type === "begin") return;
    last.controls.push(piece);
    if (type === "separate") Object.assign(last, { shown: true, start: at });
    if (type === "end") out.fields.push({ ...open.pop()!, end: at });
  }

  function run(el: Element): void {
    kids(el).forEach((k) => {
      const name = k.localName ?? "";
      if (name === "rPr") return;
      const text = k.namespaceURI !== ns ? "" : name === "t" ? (k.textContent ?? "") : (TEXT_OF[name] ?? "");
      const piece = { el: k, run: el, start: out.text.length, end: out.text.length + text.length };
      out.text += text;
      out.pieces.push(piece);
      if (name === "fldChar") field(piece);
      else if (name === "instrText") open[open.length - 1]?.controls.push(piece);
    });
  }

  function walk(el: Element): void {
    kids(el).forEach((k) => {
      if (SKIPPED.has(k.localName ?? "")) return;
      if (k.localName === "r" && k.namespaceURI === ns) run(k);
      else if (k.namespaceURI === ns || k.localName === "AlternateContent" || k.localName === "Choice") walk(k);
    });
  }

  walk(p);
  return out;
}

export const textOf = (p: Element): string => layoutOf(p).text;

const OFF = new Set(["0", "false", "off"]);

/** The parts of a paragraph's text that are in bold, as [start, end]. `base` is what its style says. */
export function boldIn(p: Element, base = false): [number, number][] {
  return layoutOf(p)
    .pieces.filter((x) => x.end > x.start)
    .filter((x) => {
      const b = child(child(x.run, "rPr"), "b");
      return b ? !OFF.has(val(b)) : base;
    })
    .reduce<[number, number][]>((list, x) => {
      const last = list[list.length - 1];
      if (last?.[1] === x.start) last[1] = x.end;
      else list.push([x.start, x.end]);
      return list;
    }, []);
}

/** Count what has no readable text in this part of the file. */
export function unreadIn(doc: Document, found: Unread): void {
  const look = (el: Element): void => {
    const name = el.localName ?? "";
    if (name === "Fallback" || name === "del" || name === "moveFrom") return;
    const label = UNREAD[name];
    // A drawing that only frames a text box is read, because the words in it are.
    const box = label === "picture" && el.getElementsByTagNameNS("*", "txbxContent").length > 0;
    if (label && !box) {
      found.set(label, (found.get(label) ?? 0) + 1);
      return;
    }
    kids(el).forEach(look);
  };
  look(doc.documentElement);
}

// ---------------------------------------------------------------------------
// Writing one change
// ---------------------------------------------------------------------------

/** The text as Word can hold it. */
export const cleanInsert = (text: string): string => text.replace(RETURNS, "\n").replace(BAD_CHARS, "");

function make(at: Element, name: string, attrs: Record<string, string> = {}): Element {
  const prefix = at.prefix ? `${at.prefix}:` : "";
  const el = at.ownerDocument.createElementNS(at.namespaceURI, `${prefix}${name}`) as Element;
  Object.entries(attrs).forEach(([k, v]) => el.setAttributeNS(at.namespaceURI, `${prefix}${k}`, v));
  return el;
}

function textEl(at: Element, name: string, text: string): Element {
  const el = make(at, name);
  el.setAttribute("xml:space", SPACE);
  el.appendChild(at.ownerDocument.createTextNode(text));
  return el;
}

const putAfter = (node: Node, ref: Node) => ref.parentNode!.insertBefore(node, ref.nextSibling);

/** A run like this one, with the same look and no content. New words leave out the marks of older changes. */
function emptyRun(run: Element, forNew = false): Element {
  const copy = run.cloneNode(false) as Element;
  const look = child(run, "rPr");
  if (!look) return copy;
  const rPr = look.cloneNode(true) as Element;
  kids(rPr)
    .filter((k) => forNew && NOT_COPIED.has(k.localName ?? ""))
    .forEach((k) => rPr.removeChild(k));
  copy.appendChild(rPr);
  return copy;
}

/** Cut a text piece in two at this place in the paragraph, so no piece crosses it. */
function cutAt(p: Element, at: number): void {
  const piece = layoutOf(p).pieces.find((x) => x.start < at && at < x.end);
  if (!piece) return;
  const text = piece.el.textContent ?? "";
  const [a, b] = [text.slice(0, at - piece.start), text.slice(at - piece.start)];
  const first = textEl(piece.run, "t", a);
  parent(piece.el).replaceChild(first, piece.el);
  putAfter(textEl(piece.run, "t", b), first);
}

/** Split the run after one of its pieces. The rest moves into a run of its own. */
function splitRunAfter(piece: Element): void {
  const run = parent(piece);
  const list = kids(run);
  const rest = list.slice(list.indexOf(piece) + 1);
  if (!rest.length) return;
  const next = emptyRun(run);
  rest.forEach((k) => next.appendChild(k));
  putAfter(next, run);
}

/** Put these pieces in runs that hold nothing else. Returns the runs in order. */
function ownRuns(p: Element, chosen: Set<Element>): Element[] {
  const runs = new Set(layoutOf(p).pieces.filter((x) => chosen.has(x.el)).map((x) => x.run));
  runs.forEach((run) => {
    kids(run)
      .filter((k) => k.localName !== "rPr")
      .filter((k, i, list) => i < list.length - 1 && chosen.has(k) !== chosen.has(list[i + 1]))
      .forEach((k) => splitRunAfter(k));
  });
  return Array.from(new Set(layoutOf(p).pieces.filter((x) => chosen.has(x.el)).map((x) => x.run)));
}

const DELETED_NAME: Record<string, string> = { t: "delText", instrText: "delInstrText" };

/** Mark whole runs as deleted, each in its own place. Runs side by side share one mark. */
function deleteRuns(runs: Element[], mark: Mark): void {
  runs.reduce<Element | null>((open, run) => {
    kids(run)
      .filter((k) => DELETED_NAME[k.localName ?? ""])
      .forEach((k) => run.replaceChild(textEl(run, DELETED_NAME[k.localName ?? ""], k.textContent ?? ""), k));
    if (open && run.previousSibling === open) {
      open.appendChild(run);
      return open;
    }
    const del = make(run, "del", { id: String(mark.revision()), author: mark.author, date: mark.date });
    parent(run).insertBefore(del, run);
    del.appendChild(run);
    return del;
  }, null);
}

/** Word does not take an insertion inside another insertion, so split the ones around this place. */
function outOfInsertions(node: Element, mark: Mark): Element {
  const box = parent(node);
  if (!INSERTED.has(box.localName ?? "")) return node;
  const rest: Node[] = [];
  for (let n = node.nextSibling; n; n = n.nextSibling) rest.push(n);
  if (rest.some((n) => n.nodeType === ELEMENT)) {
    const second = box.cloneNode(false) as Element;
    const id = Array.from({ length: second.attributes.length }, (_, i) => second.attributes[i]).find((a) => a.localName === "id");
    if (id) id.value = String(mark.revision());
    rest.forEach((n) => second.appendChild(n));
    putAfter(second, box);
  }
  return outOfInsertions(box, mark);
}

function insertedRun(look: Element, text: string, mark: Mark): Element {
  const run = emptyRun(look, true);
  text
    .split(BREAKS)
    .filter(Boolean)
    .forEach((part) => run.appendChild(part === "\n" ? make(run, "br") : part === "\t" ? make(run, "tab") : textEl(run, "t", part)));
  const ins = make(look, "ins", { id: String(mark.revision()), author: mark.author, date: mark.date });
  ins.appendChild(run);
  return ins;
}

/** A form field the firm locked, or one Word fills in from a list or from its own data. */
function isProtected(el: Element): boolean {
  return around(el)
    .filter((a) => a.localName === "sdt")
    .some((sdt) => kids(child(sdt, "sdtPr") ?? sdt).some((k) => CHOSEN.has(k.localName ?? "") || (k.localName === "lock" && LOCKED.has(val(k)))));
}

/** Comments can't sit inside a text box, so the comment goes on the paragraph that holds it. */
function outerParagraph(p: Element): Element {
  const outer = around(p).filter((a) => a.localName === "p" && a.namespaceURI === p.namespaceURI);
  return outer[outer.length - 1] ?? p;
}

/** The part of the paragraph, right under it, that this node is in. */
function directChild(p: Element, node: Element): Element {
  return parent(node) === p ? node : directChild(p, parent(node));
}

function addComment(p: Element, first: Element, last: Element, id: number | null): void {
  if (id === null) return;
  const host = outerParagraph(p);
  const at = { id: String(id) };
  host.insertBefore(make(p, "commentRangeStart", at), directChild(host, first));
  const end = make(p, "commentRangeEnd", at);
  putAfter(end, directChild(host, last));
  const run = make(p, "r");
  run.appendChild(make(p, "commentReference", at));
  putAfter(run, end);
}

/** A text box is stored twice. Old versions of Word show the second copy, so it gets the same words. */
function copyToFallback(p: Element): void {
  const box = around(p).find((a) => a.localName === "txbxContent");
  const choice = box && around(box).find((a) => a.localName === "Choice");
  const fallback = choice && child(parent(choice), "Fallback");
  if (!box || !choice || !fallback) return;
  const list = (el: Element) => {
    const found = el.getElementsByTagNameNS(p.namespaceURI, "txbxContent");
    return Array.from({ length: found.length }, (_, i) => found[i]);
  };
  const [mine, theirs] = [list(choice), list(fallback)];
  const twin = mine.length === theirs.length ? theirs[mine.indexOf(box)] : undefined;
  if (twin) parent(twin).replaceChild(box.cloneNode(true), twin);
}

/** The link, field or form field a piece is in, if any. New words go beside it, unless they belong in the middle of it. */
const holderOf = (p: Element, x: Piece, fields: Field[]): Element | Field | undefined =>
  around(x.el).slice(0, around(x.el).indexOf(p)).filter((a) => HOLDERS.has(a.localName ?? "")).pop() ?? fields.find((f) => f.shown && f.start <= x.start && x.end <= f.end);

/** Put a node before this one, and outside any insertion around it. */
function putBefore(node: Element, ref: Element, mark: Mark): void {
  const list = kids(parent(ref));
  const prev = list[list.indexOf(ref) - 1];
  const box = parent(ref);
  if (!INSERTED.has(box.localName ?? "")) box.insertBefore(node, ref);
  else if (prev) putAfter(node, outOfInsertions(prev, mark));
  else putBefore(node, box, mark);
}

/** Add words where nothing is deleted. Returns the insertion, or null when the place is protected. */
function addWords(p: Element, at: number, text: string, mark: Mark): Element | null {
  const { pieces, fields } = layoutOf(p);
  const words = pieces.filter((x) => x.end > x.start);
  const before = words.filter((x) => x.end <= at).pop();
  const after = words.find((x) => x.start >= at);
  const [left, right] = [before, after].map((x) => x && holderOf(p, x, fields));
  const inside = !!left && left === right;
  if (before && (!left || inside)) {
    if (inside && isProtected(before.el)) return null;
    const ins = insertedRun(before.run, text, mark);
    splitRunAfter(before.el);
    putAfter(ins, outOfInsertions(before.run, mark));
    return ins;
  }
  const plain = words.find((x) => !holderOf(p, x, fields))?.run ?? make(p, "r");
  const ins = insertedRun(plain, text, mark);
  if (after && !right) {
    const list = kids(after.run);
    const prev = list[list.indexOf(after.el) - 1];
    if (prev && prev.localName !== "rPr") {
      splitRunAfter(prev);
      putAfter(ins, outOfInsertions(after.run, mark));
    } else putBefore(ins, after.run, mark);
    return ins;
  }
  const beside = (x: Piece, holder: Element | Field): Element => ("nodeType" in holder ? holder : x.run);
  if (before && left) {
    const edge = "nodeType" in left ? before.el : left.controls[left.controls.length - 1].el;
    if (!("nodeType" in left)) splitRunAfter(edge);
    putAfter(ins, outOfInsertions(beside({ ...before, run: parent(edge) }, left), mark));
    return ins;
  }
  if (!after || !right) return null;
  putBefore(ins, beside({ ...after, run: "nodeType" in right ? after.run : right.controls[0].run }, right), mark);
  return ins;
}

/**
 * Write one change into a paragraph as a tracked deletion, a tracked insertion, or both, with a comment on it.
 * `start` and `end` are places in the paragraph's text as it is now.
 */
export function writeChange(p: Element, { start, end, insert }: Change, mark: Mark): Refusal {
  if (layoutOf(p).pieces.some((x) => x.start < end && x.end > start && isProtected(x.el))) return "protected";
  cutAt(p, start);
  cutAt(p, end);
  if (start === end) {
    const ins = addWords(p, start, insert, mark);
    if (!ins) return "protected";
    addComment(p, ins, ins, mark.comment);
  } else {
    const { pieces, fields } = layoutOf(p);
    const gone = new Set(pieces.filter((x) => x.end > x.start && x.start >= start && x.end <= end).map((x) => x.el));
    // When all the text a field shows goes, the field goes too. Otherwise Word would bring the text back.
    fields.filter((f) => f.shown && f.end > f.start && f.start >= start && f.end <= end).forEach((f) => f.controls.forEach((c) => gone.add(c.el)));
    const runs = ownRuns(p, gone);
    deleteRuns(runs, mark);
    const last = parent(runs[runs.length - 1]);
    const ins = insert ? insertedRun(runs.find((r) => child(r, "delText")) ?? runs[0], insert, mark) : null;
    if (ins) putAfter(ins, outOfInsertions(last, mark));
    addComment(p, parent(runs[0]), ins ?? last, mark.comment);
  }
  copyToFallback(p);
  return null;
}

/** Put the first words into a paragraph that has none. */
function fillEmpty(p: Element, text: string, mark: Mark): void {
  p.appendChild(insertedRun(make(p, "r"), text, mark));
}

/** Change a paragraph's text, one change at a time from its end, so earlier places stay right. */
export function writeChanges(p: Element, changes: Change[], mark: Mark): Refusal {
  if (!textOf(p) && changes.length) {
    fillEmpty(p, changes.map((c) => c.insert).join(""), mark);
    return null;
  }
  return [...changes].sort((a, b) => b.start - a.start).reduce<Refusal>((no, c) => no ?? writeChange(p, c, mark), null);
}

/** The run properties of a paragraph's end mark, where Word notes that the paragraph itself was added or taken out. */
function markProps(p: Element): Element {
  const pPr = child(p, "pPr") ?? make(p, "pPr");
  if (!pPr.parentNode) p.insertBefore(pPr, p.firstChild);
  const found = child(pPr, "rPr");
  if (found) return found;
  const rPr = make(p, "rPr");
  // Word wants these after the other properties, and before the section and the old version.
  pPr.insertBefore(rPr, kids(pPr).find((k) => ["sectPr", "pPrChange"].includes(k.localName ?? "")) ?? null);
  return rPr;
}

const nextTo = (p: Element): Element | undefined => {
  const list = kids(parent(p));
  return list.slice(list.indexOf(p) + 1).find((k) => k.localName === "p" || k.localName === "tbl");
};

/** Take a whole paragraph out as a tracked change. Its break stays when Word needs it: last in a cell, before a table, or at a section's end. */
export function removeParagraph(p: Element, mark: Mark): Refusal {
  const text = textOf(p);
  const refusal = text ? writeChange(p, { start: 0, end: text.length, insert: "" }, mark) : null;
  if (refusal) return refusal;
  const holds = kids(p).some((k) => !["pPr", "del", "bookmarkStart", "bookmarkEnd", "proofErr", "commentRangeStart", "commentRangeEnd", "moveFrom"].includes(k.localName ?? "") && !(k.localName === "r" && kids(k).every((x) => ["rPr", "lastRenderedPageBreak"].includes(x.localName ?? ""))));
  if (holds || nextTo(p)?.localName !== "p" || child(child(p, "pPr"), "sectPr")) return null;
  const rPr = markProps(p);
  if (child(rPr, "del")) return null;
  const del = make(p, "del", { id: String(mark.revision()), author: mark.author, date: mark.date });
  rPr.insertBefore(del, kids(rPr).find((k) => k.localName !== "ins") ?? null);
  return null;
}

const NOT_SHARED = new Set(["sectPr", "pPrChange", "rPr", "pageBreakBefore"]);

/** Add a paragraph after this one as a tracked change, with the look of `like`. Returns it. */
export function addParagraph(after: Element, like: Element, text: string, mark: Mark): Element {
  const p = make(after, "p");
  const pPr = child(like, "pPr")?.cloneNode(true) as Element | undefined;
  if (pPr) {
    kids(pPr).filter((k) => NOT_SHARED.has(k.localName ?? "")).forEach((k) => pPr.removeChild(k));
    p.appendChild(pPr);
  }
  markProps(p).appendChild(make(p, "ins", { id: String(mark.revision()), author: mark.author, date: mark.date }));
  const look = layoutOf(like).pieces.filter((x) => x.end > x.start).pop()?.run ?? make(after, "r");
  p.appendChild(insertedRun(look, text, mark));
  putAfter(p, after);
  return p;
}
