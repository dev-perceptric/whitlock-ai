/** Just enough of a browser to draw a figure in node: elements, one observer, one frame clock. */

type Point = [number, number];
type Listener = (e: unknown) => void;

const FRAME_MS = 16;
const SETTLE_FRAMES = 400;

class FakeElement {
  attrs = new Map<string, string>();
  childNodes: FakeElement[] = [];
  parent: FakeElement | null = null;
  listeners = new Map<string, Set<Listener>>();
  classList: { toggle(name: string, on: boolean): void; add(name: string): void; remove(name: string): void } = {
    toggle: (name: string, on: boolean) => {
      const names = new Set((this.attrs.get("class") ?? "").split(" ").filter(Boolean));
      if (on) names.add(name);
      else names.delete(name);
      this.attrs.set("class", [...names].sort().join(" "));
    },
    add: (name: string) => this.classList.toggle(name, true),
    remove: (name: string) => this.classList.toggle(name, false),
  };
  constructor(readonly tag: string) {}
  setAttribute(k: string, v: string) { this.attrs.set(k, String(v)); }
  appendChild(e: FakeElement) {
    if (e.parent) e.parent.childNodes = e.parent.childNodes.filter((c) => c !== e);
    e.parent = this; this.childNodes.push(e);
    return e;
  }
  remove() { if (this.parent) this.parent.childNodes = this.parent.childNodes.filter((c) => c !== this); this.parent = null; }
  replaceChildren() { this.childNodes = []; }
  addEventListener(type: string, fn: Listener) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)!).add(fn); }
  removeEventListener(type: string, fn: Listener) { this.listeners.get(type)?.delete(fn); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 320 }; }
}

/** Every number pair in a path: "M1 2L-3.5 4Z" gives 1 2 and -3.5 4; "Z" alone gives none. https://regex101.com/?regex=%28-%3F%5B%5Cd.%5D%2B%7CNaN%29%20%28-%3F%5B%5Cd.%5D%2B%7CNaN%29&flags=g&testString=M1%202L-3.5%204Z */
const PAIR = /(-?[\d.]+|NaN) (-?[\d.]+|NaN)/g;
/** "translate(3 -4)" gives 3 and -4; "scale(2)" gives none. https://regex101.com/?regex=translate%5C%28%28-%3F%5B%5Cd.%5D%2B%7CNaN%29%20%28-%3F%5B%5Cd.%5D%2B%7CNaN%29%5C%29&flags=g&testString=translate%283%20-4%29 */
const SHIFT = /translate\((-?[\d.]+|NaN) (-?[\d.]+|NaN)\)/;

function walk(e: FakeElement, at: Point, points: Point[], text: string[]) {
  if (e.tag === "clipPath") return;
  const move = SHIFT.exec(e.attrs.get("transform") ?? "");
  const [x, y] = move ? [at[0] + Number(move[1]), at[1] + Number(move[2])] : at;
  text.push(`${e.tag} ${[...e.attrs].map(([k, v]) => `${k}=${v}`).join(" ")}`);
  if (!e.attrs.has("clip-path")) for (const m of (e.attrs.get("d") ?? "").matchAll(PAIR)) points.push([x + Number(m[1]), y + Number(m[2])]);
  if (e.attrs.has("cx")) {
    const [cx, cy] = [x + Number(e.attrs.get("cx")), y + Number(e.attrs.get("cy"))];
    const r = Number(e.attrs.get("r") ?? e.attrs.get("rx"));
    points.push([cx - r, cy - r], [cx + r, cy + r]);
  }
  for (const c of e.childNodes) walk(c, [x, y], points, text);
}

export function fakeDom() {
  const g = globalThis as unknown as Record<string, unknown>;
  const names = ["document", "window", "requestAnimationFrame", "cancelAnimationFrame", "IntersectionObserver", "matchMedia"];
  const before = names.map((n) => [n, Object.getOwnPropertyDescriptor(g, n)] as const);
  const now = performance.now;
  let clock = 1000;
  let queue: Array<() => void> = [];
  let observed = 0;
  performance.now = () => clock;
  const set = (name: string, value: unknown) => Object.defineProperty(g, name, { value, configurable: true, writable: true });
  set("document", { createElementNS: (_ns: string, tag: string) => new FakeElement(tag) });
  // a lifted finger waits before it lets go; here it lets go at once
  set("window", { setTimeout: (fn: () => void) => { fn(); return 0; } });
  set("requestAnimationFrame", (fn: () => void) => queue.push(fn));
  set("cancelAnimationFrame", () => { queue = []; });
  set("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  set("IntersectionObserver", class {
    constructor(private seen: (es: unknown[]) => void) {}
    observe(target: unknown) { observed++; this.seen([{ target, isIntersecting: true }]); }
    unobserve() { observed--; }
    disconnect() {}
  });
  const fire = (stage: unknown, type: string, at: Point = [0, 0]) =>
    (stage as FakeElement).listeners.get(type)?.forEach((fn) => fn({ clientX: at[0], clientY: at[1], pointerType: "mouse" }));
  const frame = () => {
    clock += FRAME_MS;
    const frames = queue;
    queue = [];
    frames.forEach((f) => f());
  };
  return {
    stage: () => ({ stage: new FakeElement("div") as unknown as HTMLElement, svg: new FakeElement("svg") as unknown as SVGSVGElement }),
    frame,
    settle() {
      for (let i = 0; i < SETTLE_FRAMES && queue.length; i++) frame();
      if (queue.length) throw new Error("the figure never comes to rest");
    },
    point: (stage: HTMLElement, at: Point) => fire(stage, "pointermove", at),
    leave: (stage: HTMLElement) => fire(stage, "pointerleave"),
    drawing(svg: SVGSVGElement) {
      const points: Point[] = [], text: string[] = [];
      walk(svg as unknown as FakeElement, [0, 0], points, text);
      return { points, text: text.join("\n") };
    },
    listening: (stage: HTMLElement) => [...(stage as unknown as FakeElement).listeners.values()].reduce((n, s) => n + s.size, 0),
    watching: () => observed,
    restore() {
      performance.now = now;
      for (const [n, d] of before) if (d) Object.defineProperty(g, n, d); else delete g[n];
    },
  };
}
