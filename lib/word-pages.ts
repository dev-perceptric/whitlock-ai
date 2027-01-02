import { findAll, findQuoteIn, findWhole, type Range } from "./pdf-find";
import { bareQuote } from "./read-find";
import { readWord, type Block } from "./word-text";
import { MAX_ZOOM, MIN_ZOOM, type PageFile, type QuoteMark } from "./page-file";

// Draws a Word file as pages in a scrolling box, with tracked changes shown. The file's own
// styles live in a shadow root, so they cannot touch the app. Browser only.

const SIDE_GAP = 32;
const MAX_FIT_WIDTH = 900;
/** In a narrow panel the page's white margins are cut before its words get smaller than this. */
const READABLE = 0.85;
/** How far above a mark to stop, so the lines before it can be read too. */
const MARK_MARGIN = 120;
const HTTP_GONE = [401, 403, 404];

const LOOK = `
:host { all: initial; display: block; }
.sheet { width: max-content; margin: 0 auto; }
section { background: #fff; color: #000; box-sizing: border-box; margin: 0 0 16px; box-shadow: 0 1px 3px rgb(0 0 0 / 0.14); position: relative; overflow: hidden; }
ins { color: #1f7a4d; text-decoration: underline; }
del { color: #b3261e; text-decoration: line-through; }
mark { color: inherit; background: rgb(255 204 0 / 0.42); border-radius: 2px; }
mark.on { background: rgb(255 170 0 / 0.65); }
a { color: #1a56b0; }
/* The numbers Word shows, worked out by lib/word-numbers.ts. They replace the ones the drawing library counts. */
p[data-number]::before { content: attr(data-number) "\\9" !important; }
`;
// The start of a rule for the whole page. The library writes its counters there, and a shadow root has none.
// https://regex101.com/?regex=%3Aroot%5Cb&flags=g&testString=%3Aroot%20%7B%20counter-reset%3A%20a%201%20%7D
const ROOT = /:root\b/g;

// A link to another site's file inside a style. Matches "url(https://a.com/x)" and "@import 'x'"; rejects "url(data:font/ttf;base64,AA)".
// https://regex101.com/?regex=url%5C((%3F!%5Cs*%5B%22'%5D%3Fdata%3A)%5B%5E)%5D*%5C)%7C%40import%5B%5E%3B%5D*%3B%3F&flags=gi&testString=url(https%3A%2F%2Fa.com%2Fx)%20url(data%3Afont%2Fttf%3Bbase64%2CAA)
const OUTSIDE = /url\((?!\s*["']?data:)[^)]*\)|@import[^;]*;?/gi;
const SAFE_LINKS = ["http:", "https:", "mailto:"];

type Spot = { page: number; ranges: Range[] };

export class WordPages implements PageFile {
  private zoom = 1;
  private closed = false;
  private hits: HTMLElement[][] = [];
  private current = -1;

  private constructor(
    private box: HTMLElement,
    private sheet: HTMLElement,
    private pages: HTMLElement[],
    private blocks: Block[],
  ) {}

  static async open(url: string, box: HTMLElement, signal: AbortSignal): Promise<WordPages> {
    const [lib, res] = await Promise.all([import("docx-preview"), fetch(url, { signal })]);
    if (!res.ok) throw Object.assign(new Error("Could not load the file."), { status: HTTP_GONE.includes(res.status) ? res.status : 0 });
    const data = await res.arrayBuffer();
    const sheet = document.createElement("div");
    const styles = document.createElement("div");
    sheet.className = "sheet";
    await lib
      .renderAsync(data, sheet, styles, { className: "w", inWrapper: false, renderChanges: true, renderAltChunks: false, renderComments: false, ignoreLastRenderedPageBreak: false, useBase64URL: true, experimental: false })
      .catch((err: unknown) => {
        throw Object.assign(new Error("This Word file could not be drawn."), { name: "InvalidPDFException", cause: err });
      });
    signal.throwIfAborted();
    clean(sheet, styles);
    const blocks = await readWord(new Uint8Array(data)).then((f) => f.blocks).catch(() => []);
    number(sheet, blocks);
    signal.throwIfAborted();
    const host = document.createElement("div");
    const look = document.createElement("style");
    look.textContent = LOOK;
    host.attachShadow({ mode: "open" }).append(styles, look, sheet);
    box.replaceChildren(host);
    const pages = Array.from(sheet.querySelectorAll<HTMLElement>("section"));
    pages.forEach((p, i) => p.setAttribute("aria-label", `Page ${i + 1}`));
    const view = new WordPages(box, sheet, pages, blocks);
    view.resize();
    return view;
  }

  get count(): number {
    return this.pages.length;
  }

  get place(): number {
    return this.current;
  }

  private top(el: Element): number {
    return el.getBoundingClientRect().top - this.box.getBoundingClientRect().top;
  }

  goTo(n: number): void {
    const p = this.pages[Math.min(Math.max(1, n), this.count) - 1];
    if (p) this.box.scrollTop += this.top(p) - SIDE_GAP / 2;
  }

  pageNow(): number {
    const middle = this.box.clientHeight / 2;
    return this.pages.findLastIndex((p) => this.top(p) <= middle) + 1 || 1;
  }

  setZoom(zoom: number): number {
    this.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    this.resize();
    return this.zoom;
  }

  /** Fit the page to the box, and keep the same spot in view. */
  resize(): void {
    if (this.closed || !this.pages.length) return;
    const now = this.pages[this.pageNow() - 1];
    const within = -this.top(now) / (now.getBoundingClientRect().height || 1);
    this.sheet.style.setProperty("zoom", "1");
    const width = Math.max(...this.pages.map((p) => p.offsetWidth)) || 1;
    const look = getComputedStyle(this.pages[0]);
    const words = width - parseFloat(look.paddingLeft) - parseFloat(look.paddingRight);
    const room = this.box.clientWidth - SIDE_GAP;
    const whole = Math.min(room, MAX_FIT_WIDTH) / width;
    const fit = Math.max(whole, Math.min(room / words, READABLE));
    this.sheet.style.setProperty("zoom", String(fit * this.zoom));
    this.box.scrollLeft = (this.box.scrollWidth - this.box.clientWidth) / 2;
    if (this.box.scrollTop) this.box.scrollTop += this.top(now) + within * now.getBoundingClientRect().height;
  }

  /** Word files are cited by their text, whose pages differ from the drawn ones, so every page is searched: first for the whole quote, then for its start. */
  async showQuote(whole: string): Promise<QuoteMark> {
    this.unmark();
    // The drawn numbers are not text, so a quote is also looked for without them.
    const bare = bareQuote(this.blocks, whole);
    for (const [look, mark, quote] of [[findWhole, "marked", whole], [findWhole, "marked", bare], [findQuoteIn, "part", bare]] as const) {
      for (const [page, el] of this.pages.entries()) {
        const ranges = look(texts(el, false).map((t) => t.data), quote);
        if (!ranges) continue;
        this.mark([{ page, ranges }], false);
        this.show(0);
        return mark;
      }
    }
    return "missing";
  }

  async find(words: string): Promise<number> {
    this.unmark();
    const spots = words.trim() ? this.pages.flatMap((el, page) => findAll(texts(el, true).map((t) => t.data), words).map((ranges) => ({ page, ranges }))) : [];
    const here = this.pageNow() - 1;
    this.mark(spots, true);
    this.show(Math.max(0, spots.findIndex((s) => s.page >= here)));
    return spots.length;
  }

  step(by: 1 | -1): number {
    if (this.hits.length) this.show((this.current + by + this.hits.length) % this.hits.length);
    return this.current;
  }

  private show(i: number): void {
    this.current = i;
    this.hits.forEach((marks, n) => marks.forEach((m) => m.classList.toggle("on", n === i)));
    const first = this.hits[i]?.[0];
    if (first) this.box.scrollTop += this.top(first) - MARK_MARGIN;
  }

  /** Wrap the found words. Each page's text is cut from its end, so earlier places stay right. */
  private mark(spots: Spot[], deleted: boolean): void {
    this.hits = spots.map(() => []);
    new Set(spots.map((s) => s.page)).forEach((page) => {
      const nodes = texts(this.pages[page], deleted);
      const parts = spots.flatMap((s, hit) => (s.page === page ? s.ranges.map((r) => ({ ...r, hit })) : []));
      parts
        .sort((a, b) => b.item - a.item || b.start - a.start)
        .forEach((r) => {
          const piece = nodes[r.item].splitText(r.start);
          piece.splitText(r.end - r.start);
          const mark = document.createElement("mark");
          piece.replaceWith(mark);
          mark.append(piece);
          this.hits[r.hit].unshift(mark);
        });
    });
  }

  private unmark(): void {
    this.hits.flat().forEach((m) => {
      const parent = m.parentNode;
      m.replaceWith(...m.childNodes);
      parent?.normalize();
    });
    this.hits = [];
    this.current = -1;
  }

  close(): void {
    this.closed = true;
    this.box.replaceChildren();
  }
}

const squeeze = (t: string) => t.replace(/\s+/g, "");
/** How far ahead to look for a paragraph the library left out or drew elsewhere. */
const AHEAD = 50;

/** Write each paragraph's real number on it. The drawn paragraphs come in the order of the file. */
function number(sheet: HTMLElement, blocks: Block[]): void {
  const drawn = Array.from(sheet.querySelectorAll<HTMLElement>("p")).filter((p) => !p.closest("header, footer"));
  const words = blocks.map((b) => squeeze(b.text));
  let at = 0;
  drawn.forEach((p) => {
    const text = squeeze(texts(p, false).map((t) => t.data).join(""));
    const found = words.slice(at, at + AHEAD).indexOf(text);
    if (found < 0) return;
    const { label } = blocks[at + found];
    if (label) p.dataset.number = label;
    at += found + 1;
  });
}

/** The pieces of text on a page, in order. Whitlock never cites deleted words. */
function texts(page: HTMLElement, deleted: boolean): Text[] {
  const walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  const out: Text[] = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (deleted || !n.parentElement?.closest("del")) out.push(n as Text);
  return out;
}

/** A Word file comes from outside the firm. Keep its look, and drop anything that loads or runs. */
function clean(sheet: HTMLElement, styles: HTMLElement): void {
  sheet.querySelectorAll("script, iframe, object, embed").forEach((el) => el.remove());
  styles.querySelectorAll("style").forEach((s) => {
    s.textContent = (s.textContent ?? "").replace(OUTSIDE, "none").replace(ROOT, ".sheet");
  });
  sheet.querySelectorAll<HTMLAnchorElement>("a").forEach((a) => {
    const to = a.getAttribute("href") ?? "";
    const safe = URL.canParse(to) && SAFE_LINKS.includes(new URL(to).protocol);
    a.removeAttribute("href");
    if (safe) Object.assign(a, { href: to, target: "_blank", rel: "noopener noreferrer" });
  });
}
