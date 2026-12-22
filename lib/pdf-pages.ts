import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy, RenderTask, TextLayer } from "pdfjs-dist";
import { findAll, findQuoteIn, type Range } from "./pdf-find";

// Draws a PDF's real pages in a scrolling box. Only pages near the screen are drawn, one at a
// time, and pages far away give their memory back. Text lies over each page, so it can be
// selected, and quotes can be marked. Browser only.

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 3;
export const ZOOM_STEP = 0.25;

/** Draw pages this far outside the box, so scrolling does not show blanks. */
const NEAR = "600px 0px";
/** A page never uses more pixels than this, or phones run out of memory. */
const MAX_PIXELS = 12_000_000;
const SIDE_GAP = 32;
const MAX_FIT_WIDTH = 900;
/** The assets scripts/pdf-assets.mjs copies into public/pdf. */
const ASSETS = "/pdf/";
/** How far above a mark to stop, so the lines before it can be read too. */
const MARK_MARGIN = 120;
const HTTP_AUTH = [401, 403];
const NOT_FOUND = 404;

export type Mark = { page: number; ranges: Range[] };
type Page = { n: number; box: HTMLDivElement; proxy: PDFPageProxy | null; drawn: number; near: boolean; task: RenderTask | null; layer: TextLayer | null; words: string[] | null };

/** Open failures the viewer can explain. */
export type PdfProblem = "locked" | "broken" | "gone" | "network";

export class PdfPages {
  private pages: Page[] = [];
  private queue: Promise<void> = Promise.resolve();
  private zoom = 1;
  private closed = false;
  private marks: Mark[] = [];
  private current = -1;
  private seen: IntersectionObserver | null = null;
  private width = 0;

  private constructor(
    private lib: typeof import("pdfjs-dist"),
    private task: PDFDocumentLoadingTask,
    private doc: PDFDocumentProxy,
    private box: HTMLElement,
    private base: { width: number; height: number },
  ) {}

  static async open(url: string, box: HTMLElement, signal: AbortSignal): Promise<PdfPages> {
    // Loaded only when a PDF is opened. The legacy build also runs on older browsers in law firms.
    const lib = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as unknown as typeof import("pdfjs-dist");
    lib.GlobalWorkerOptions.workerPort ??= new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url), { type: "module" });
    const task = lib.getDocument({
      url,
      cMapUrl: `${ASSETS}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${ASSETS}standard_fonts/`,
      wasmUrl: `${ASSETS}wasm/`,
      iccUrl: `${ASSETS}iccs/`,
    });
    signal.addEventListener("abort", () => void task.destroy(), { once: true });
    const doc = await task.promise;
    const first = await doc.getPage(1);
    const size = first.getViewport({ scale: 1 });
    signal.throwIfAborted();
    const view = new PdfPages(lib, task, doc, box, { width: size.width, height: size.height });
    view.build();
    return view;
  }

  get count(): number {
    return this.doc.numPages;
  }

  private get scale(): number {
    return (Math.min(this.width - SIDE_GAP, MAX_FIT_WIDTH) / this.base.width) * this.zoom;
  }

  private build(): void {
    this.width = this.box.clientWidth;
    this.seen = new IntersectionObserver((list) => list.forEach((e) => this.onNear(Number((e.target as HTMLElement).dataset.page), e.isIntersecting)), { root: this.box, rootMargin: NEAR });
    this.pages = Array.from({ length: this.count }, (_, i) => {
      const box = document.createElement("div");
      box.className = "pdf-page";
      box.dataset.page = String(i + 1);
      box.setAttribute("aria-label", `Page ${i + 1}`);
      return { n: i + 1, box, proxy: null, drawn: 0, near: false, task: null, layer: null, words: null };
    });
    this.pages.forEach((p) => this.size(p));
    this.box.replaceChildren(...this.pages.map((p) => p.box));
    this.pages.forEach((p) => this.seen?.observe(p.box));
  }

  /** Set a page's size. Until it is opened, the first page's size is a good guess. */
  private size(p: Page): void {
    const v = p.proxy?.getViewport({ scale: this.scale });
    p.box.style.width = `${Math.floor(v?.width ?? this.base.width * this.scale)}px`;
    p.box.style.height = `${Math.floor(v?.height ?? this.base.height * this.scale)}px`;
    // The text layer multiplies its font sizes by these.
    p.box.style.setProperty("--scale-factor", String(this.scale));
    p.box.style.setProperty("--total-scale-factor", String(this.scale * (p.proxy?.userUnit ?? 1)));
  }

  private onNear(n: number, near: boolean): void {
    const p = this.pages[n - 1];
    if (!p) return;
    p.near = near;
    if (near) this.enqueue(p);
    else this.clear(p);
  }

  private enqueue(p: Page): void {
    this.queue = this.queue.then(() => this.draw(p)).catch((err) => console.warn(`PDF page ${p.n}`, err));
  }

  private clear(p: Page): void {
    p.task?.cancel();
    p.layer?.cancel();
    p.layer = null;
    p.drawn = 0;
    // A canvas with no size gives its memory back at once in Safari.
    p.box.querySelectorAll("canvas").forEach((c) => Object.assign(c, { width: 0, height: 0 }));
    p.box.replaceChildren();
    p.proxy?.cleanup();
  }

  private async draw(p: Page): Promise<void> {
    const scale = this.scale;
    if (this.closed || !p.near || p.drawn === scale) return;
    p.proxy ??= await this.doc.getPage(p.n);
    this.size(p);
    const viewport = p.proxy.getViewport({ scale });
    const pixels = viewport.width * viewport.height;
    const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / pixels));
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width * ratio);
    canvas.height = Math.floor(viewport.height * ratio);
    canvas.setAttribute("aria-hidden", "true");
    p.task = p.proxy.render({ canvas, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] });
    const ok = await p.task.promise.then(() => true, (err: Error) => {
      if (err.name === "RenderingCancelledException") return false;
      throw err;
    });
    p.task = null;
    if (!ok || this.closed || !p.near || scale !== this.scale) return;
    const text = document.createElement("div");
    text.className = "textLayer";
    const layer = new this.lib.TextLayer({ textContentSource: await p.proxy.getTextContent(), container: text, viewport });
    await layer.render();
    if (this.closed || !p.near || scale !== this.scale) return;
    p.layer = layer;
    p.words = layer.textContentItemsStr;
    p.drawn = scale;
    p.box.replaceChildren(canvas, text);
    this.paint(p);
  }

  /** Put <mark> around the found words of one drawn page. */
  private paint(p: Page): void {
    const layer = p.layer;
    if (!layer) return;
    const mine = this.marks.map((m, i) => ({ ...m, on: i === this.current })).filter((m) => m.page === p.n);
    layer.textDivs.forEach((div, item) => {
      const text = layer.textContentItemsStr[item];
      const parts = mine.flatMap((m) => m.ranges.filter((r) => r.item === item).map((r) => ({ ...r, on: m.on }))).sort((a, b) => a.start - b.start);
      if (!parts.length && !div.querySelector("mark")) return;
      const nodes: (string | HTMLElement)[] = [];
      let at = 0;
      parts.forEach((r) => {
        const mark = document.createElement("mark");
        mark.className = r.on ? "on" : "";
        mark.textContent = text.slice(r.start, r.end);
        nodes.push(text.slice(at, r.start), mark);
        at = r.end;
      });
      div.replaceChildren(...nodes, text.slice(at));
    });
  }

  /** One page's text pieces, the same ones the text layer shows. */
  private async words(n: number): Promise<string[]> {
    const p = this.pages[n - 1];
    if (p.words) return p.words;
    p.proxy ??= await this.doc.getPage(n);
    const content = await p.proxy.getTextContent();
    p.words = content.items.flatMap((i) => ("str" in i ? [i.str] : []));
    return p.words;
  }

  /**
   * Mark a quote and scroll to it. The cited page is checked first, then the others.
   * Returns "scan" when the cited page is a picture with no text to mark.
   */
  async showQuote(quote: string, page: number | null): Promise<"marked" | "scan" | "missing"> {
    const cited = page && page <= this.count ? page : 1;
    const order = [cited, ...this.pages.map((p) => p.n).filter((n) => n !== cited)];
    for (const n of order) {
      const ranges = findQuoteIn(await this.words(n), quote);
      if (this.closed) return "missing";
      if (ranges) {
        this.setMarks([{ page: n, ranges }], 0);
        return "marked";
      }
    }
    this.goTo(cited);
    return (await this.words(cited)).join("").trim() ? "missing" : "scan";
  }

  /** Mark every place some words appear. Returns how many there are. */
  async find(words: string): Promise<number> {
    const marks: Mark[] = [];
    for (const p of this.pages) {
      const hits = words.trim() ? findAll(await this.words(p.n), words) : [];
      if (this.closed) return 0;
      marks.push(...hits.map((ranges) => ({ page: p.n, ranges })));
    }
    const here = this.pageNow();
    this.setMarks(marks, Math.max(0, marks.findIndex((m) => m.page >= here)));
    return marks.length;
  }

  /** Go to the next or previous mark, round to the start again. Returns its place in the list. */
  step(by: 1 | -1): number {
    if (!this.marks.length) return 0;
    this.setMarks(this.marks, (this.current + by + this.marks.length) % this.marks.length);
    return this.current;
  }

  get place(): number {
    return this.current;
  }

  private setMarks(marks: Mark[], current: number): void {
    this.marks = marks;
    this.current = current;
    this.pages.filter((p) => p.drawn).forEach((p) => this.paint(p));
    if (marks[current]) this.toMark(marks[current].page);
  }

  private toMark(n: number): void {
    this.goTo(n);
    const p = this.pages[n - 1];
    p.near = true;
    this.enqueue(p);
    // After the page is drawn, move to the marked words.
    this.queue = this.queue.then(() => {
      const mark = p.box.querySelector("mark.on");
      if (mark && !this.closed) this.box.scrollTop += mark.getBoundingClientRect().top - this.box.getBoundingClientRect().top - MARK_MARGIN;
    });
  }

  goTo(n: number): void {
    const p = this.pages[Math.min(Math.max(1, n), this.count) - 1];
    this.box.scrollTop += p.box.getBoundingClientRect().top - this.box.getBoundingClientRect().top - SIDE_GAP / 2;
  }

  /** The page at the middle of the box. */
  pageNow(): number {
    const middle = this.box.getBoundingClientRect().top + this.box.clientHeight / 2;
    return this.pages.findLast((p) => p.box.getBoundingClientRect().top <= middle)?.n ?? 1;
  }

  /** Change the zoom and keep the same spot of the document in view. */
  setZoom(zoom: number): number {
    this.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    this.resize();
    return this.zoom;
  }

  /** Fit the pages again after the box or the zoom changed. */
  resize(): void {
    if (this.closed) return;
    const p = this.pages[this.pageNow() - 1];
    const top = this.box.getBoundingClientRect().top;
    const within = (top - p.box.getBoundingClientRect().top) / p.box.offsetHeight;
    this.width = this.box.clientWidth;
    this.pages.forEach((x) => this.size(x));
    this.box.scrollTop += p.box.getBoundingClientRect().top + within * p.box.offsetHeight - top;
    this.pages.filter((x) => x.near).forEach((x) => {
      x.task?.cancel();
      this.enqueue(x);
    });
  }

  close(): void {
    this.closed = true;
    this.seen?.disconnect();
    this.pages.forEach((p) => this.clear(p));
    this.box.replaceChildren();
    void this.task.destroy();
  }
}

/** Why a PDF did not open, from the error pdf.js gives. */
export function problemOf(err: unknown): PdfProblem {
  const { name = "", status = 0 } = (err ?? {}) as { name?: string; status?: number };
  if (name === "PasswordException") return "locked";
  if (name === "InvalidPDFException") return "broken";
  return status === NOT_FOUND || HTTP_AUTH.includes(status) ? "gone" : "network";
}
