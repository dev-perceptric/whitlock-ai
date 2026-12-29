import { bezier, reducedMotion, spring, stepS } from "./motion";
import { block, card, facingLeft, facingRight, hollow, light, marks, onPlate, plate, plateIn, round, slide, writing, type Place, type Scene } from "./shapes";
import { Cam, clamp, facing, fit, hull, lerp, open, poly, proj, ringAt, rrect, run, seg, type Ring } from "./iso";
import { disposer, mk, put, register, solid, type Disposer } from "./stage";

/**
 * The process line: three pages leave a file box, ride through a reader that
 * marks a passage on each, and become finished work on the board at the end.
 * The whole drawing is a function of one clock, so a step can be picked, the
 * clock can be stopped, and a phone can follow the pages from place to place.
 */

export type Outcome = "answer" | "table" | "redline" | "list" | "timeline" | "bills" | "letter";
export type Line = {
  /** Moves the clock to the start of a step. */
  go(step: number): void;
  play(on: boolean): void;
  destroy(): void;
};
type Options = {
  outcome: Outcome;
  /** The step being shown, and how far through it the clock is, from 0 to 1. */
  onStep(step: number, done: number): void;
};

const FRAME = { width: 1200, height: 430, margin: 28 };
/** How much of the drawing a phone shows at once. */
const PHONE = { width: 520, height: 372 };
const AZIMUTH = 16, TILT = 0.5;

/* ---------- where things stand ---------- */

const BELT = { x0: 60, x1: 560, y0: 2, y1: 42, z: 6 };
const LANE = 22;
const PAGE = { w: 42, h: 56, thick: 1.4 };
const BOX = { x0: -4, x1: 66, y0: -8, y1: 52, h: 46, wall: 3 };
const READER = { x0: 276, x1: 342, y0: -6, y1: 50, h: 88 };
const WINDOW = { u0: 9, v0: 16, u1: 57, v1: 76 };
const BOARD = { x: 488, y: 58, w: 142, h: 104, foot: 7 };
const PAGES = 3;
/** In the box, a page's top shows over the rim; it has to clear the rim before it moves along. */
const SUNK = -9, TUCKED = 10, CLEAR = 52, IN_BOX_X = 11, IN_BOX_Y = [36, 22, 8];
const WAITING = [198, 147, 96], READ = [442, 396, 350], GONE = 536;
const SCAN = READER.x0 + (WINDOW.u0 + WINDOW.u1) / 2;

/* ---------- when things happen, in ms ---------- */

const RISE = { every: 420, up: 620, along: 900 };
const PASS = { every: 780, lasts: 1900 };
const LAND = { every: 700, lasts: 900, shows: 600, fade: 420 };
const REFILL = 700, HOLD = 2600, CLEARING = 400;
const STEP_1 = RISE.every * (PAGES - 1) + RISE.up + RISE.along + 150;
const STEP_2 = STEP_1 + PASS.every * (PAGES - 1) + PASS.lasts + 100;
const STEP_3 = STEP_2 + LAND.every * (PAGES - 1) + LAND.lasts + LAND.fade + HOLD;
const STARTS = [0, STEP_1, STEP_2, STEP_3];
/** With motion turned off: one page delivered, one leaving the reader, one waiting. */
const STILL = [STEP_3 - 1, STEP_1 + PASS.every + PASS.lasts * 0.62, STEP_1 - 1];

const ease = bezier(0.65, 0, 0.35, 1);
/** How far `t` is through something that starts at `from` and lasts `ms`, eased. */
const through = (t: number, from: number, ms: number) => ease(clamp((t - from) / ms, 0, 1));

type Pose = { x: number; y: number; z: number };
/** Where a page is at time `t`. Once it is delivered, the next one takes its place in the box. */
function poseOf(i: number, t: number): Pose {
  const next = through(t, STEP_2 + LAND.every * (PAGES - 1) + LAND.lasts + i * 160, REFILL);
  if (next > 0) return { x: IN_BOX_X, y: IN_BOX_Y[i], z: lerp(SUNK, TUCKED, next) };
  const rise = i * RISE.every, along = through(t, rise + RISE.up, RISE.along);
  const pass = through(t, STEP_1 + i * PASS.every, PASS.lasts), land = through(t, STEP_2 + i * LAND.every, LAND.lasts);
  return {
    x: along < 1 ? lerp(IN_BOX_X, WAITING[i], along) : land > 0 ? lerp(READ[i], GONE, land) : lerp(WAITING[i], READ[i], pass),
    y: lerp(IN_BOX_Y[i], LANE, along),
    // it goes down onto the belt only once it is past the side of the box
    z: along > 0 ? lerp(CLEAR, BELT.z, clamp((along - 0.72) / 0.28, 0, 1)) : lerp(TUCKED, CLEAR, through(t, rise, RISE.up)),
  };
}

/* ---------- what ends up on the board ---------- */

/** Something drawn on the board: a path and its class. `tape` is a gray fill on the public pages. */
type Ink = { d: string; cls: "nf" | "nf lo" | "fo tape" | "tape" };
type Sheet = { head: Ink[]; parts: Ink[][]; end?: Ink[] };

function sheetFor(outcome: Outcome, s: Scene, at: Place): Sheet {
  const { P } = s, R = BOARD.w - 12, L = 12;
  const box = (u0: number, v0: number, u1: number, v1: number, cls: Ink["cls"] = "nf", r = 2): Ink => ({ d: marks(P, at, [card(u0, v0, u1, v1, r)[0]]), cls });
  const lines = (u: number, v: number, lengths: number[], cls: Ink["cls"] = "nf lo", lead = 6): Ink => ({ d: writing(P, at, u, v, lengths, lead), cls });
  const dot = (u: number, v: number, r: number, cls: Ink["cls"]): Ink => ({ d: marks(P, at, [round(u, v, r)]), cls });
  const three = <T,>(make: (i: number) => T) => Array.from({ length: PAGES }, (_, i) => make(i));
  const title = [box(L, 88, L + 44, 94, "nf", 3)];
  switch (outcome) {
    // a question, and an answer with a source after each sentence
    case "answer":
      return {
        head: [box(62, 82, R, 96, "nf", 6), lines(70, 89, [52])],
        parts: three((i) => [lines(L, 70 - i * 21, [112, 84 - i * 12], "nf"), box(L + 90 - i * 12, 61 - i * 21, L + 102 - i * 12, 67 - i * 21, "tape")]),
      };
    // a row for each document
    case "table":
      return {
        head: [lines(L, 92, [30], "nf"), lines(54, 92, [18], "nf"), lines(82, 92, [18], "nf"), lines(110, 92, [18], "nf"), { d: writing(P, at, L, 84, [R - L], 1), cls: "nf lo" }],
        parts: three((i) => [
          lines(L, 73 - i * 24, [30, 20], "nf", 7),
          ...[0, 1, 2].map((c) => box(52 + c * 28, 62 - i * 24, 75 + c * 28, 78 - i * 24, c === [1, 2, 0][i] ? "tape" : "nf", 3)),
        ]),
      };
    // struck wording, with the new wording under it
    case "redline":
      return {
        head: title,
        parts: three((i) => {
          const v = 80 - i * 26, cut = 72 - i * 10;
          return [lines(L, v, [118]), box(L, v - 9.5, L + cut, v - 4.5, "nf lo", 1.5), lines(L - 3, v - 7, [cut + 6], "nf"), box(L, v - 18, L + 96 - i * 16, v - 12.5, "fo tape", 2.4)];
        }),
      };
    // findings, each with its mark
    case "list":
      return {
        head: title,
        parts: three((i) => [box(L, 66 - i * 25, L + 13, 79 - i * 25, i === 1 ? "nf" : "tape", 3), lines(L + 21, 76 - i * 25, [66 - i * 9], "nf"), lines(L + 21, 69 - i * 25, [96])]),
      };
    // events in order of date
    case "timeline":
      return {
        head: [{ d: writing(P, at, L, 50, [R - L], 1), cls: "nf" }],
        parts: three((i) => {
          const u = 30 + i * 41, up = i % 2 === 0, v = up ? 68 : 12;
          return [{ d: seg(P(...at(u, 50, 0)), P(...at(u, up ? 68 : 32, 0))), cls: "nf" }, box(u - 18, v, u + 18, v + 20, i === 1 ? "tape" : "nf", 3), lines(u - 12, v + 13, [24, 15], "nf", 6), dot(u, 50, 3.6, "tape")];
        }),
      };
    // charges, then their total
    case "bills":
      return {
        head: title,
        parts: three((i) => [lines(L, 76 - i * 18, [54 - i * 8], "nf"), lines(L, 70 - i * 18, [30]), box(R - 30, 68 - i * 18, R, 78 - i * 18, "nf", 2)]),
        end: [{ d: writing(P, at, L, 25, [R - L], 1), cls: "nf" }, lines(L, 15, [26], "nf"), box(R - 42, 8, R, 20, "tape", 3)],
      };
    // paragraphs with a source beside each, and a place to sign
    case "letter":
      return {
        head: [lines(L, 94, [34, 22], "nf", 5)],
        parts: three((i) => [lines(L, 78 - i * 20, [104, 104, 70 - i * 10], "nf lo", 5), box(R - 9, 69 - i * 20, R, 78 - i * 20, "tape", 2)]),
        end: [{ d: open([[L, 11], [L + 8, 17], [L + 12, 9], [L + 20, 16], [L + 26, 11], [L + 38, 13]].map(([u, v]) => P(...at(u, v, 0)))), cls: "nf" }],
      };
  }
}

/* ---------- the pages ---------- */

const TOP = PAGE.h - 9, LEAD = 7.4;
const WRITING = [[22, 30, 30, 26, 30, 18], [30, 30, 20, 30, 30, 24], [16, 30, 26, 30, 30, 20]];
/** The line of each page that gets marked. */
const MARKED = [2, 3, 4];

/** Draws page `i` from `cut` to its right edge, with its passage marked from `marked` on. */
function drawPage(s: Scene, el: ReturnType<typeof pageIn>, i: number, cut: number, marked: number) {
  const at = facingLeft(0), u0 = 6;
  put(el.solid, plate(s.P, at, card(cut, 0, PAGE.w, PAGE.h, cut > 0 ? 0.4 : 2, 1)[0], null, PAGE.thick));
  el.text.setAttribute("d", WRITING[i].map((len, k) => (u0 + len <= cut ? "" : writing(s.P, at, Math.max(u0, cut), TOP - k * LEAD, [u0 + len - Math.max(u0, cut)], 1))).join(""));
  const from = Math.max(u0 - 2, cut, marked), to = u0 + WRITING[i][MARKED[i]] + 2, v = TOP - MARKED[i] * LEAD;
  el.mark.setAttribute("d", from < to - 0.5 ? poly(onPlate(s.P, at, rrect(from, v - 2.6, to, v + 2.6, Math.min(1.4, (to - from) / 2)))) : "");
}
function pageIn(parent: Element) {
  const el = solid(parent);
  return { solid: el, g: el.g, mark: mk("path", { class: "fo tape" }, el.g), text: mk("path", { class: "nf lo" }, el.g) };
}
const show = (el: Element, on: boolean) => el.setAttribute("visibility", on ? "visible" : "hidden");

let clips = 0;

/* ---------- the line itself ---------- */

export function line(stage: HTMLElement, svg: SVGSVGElement, { outcome, onStep }: Options): Line {
  const bag: Disposer = disposer();
  bag.add(() => svg.replaceChildren());
  const C = Cam(AZIMUTH, TILT, 1);
  const extent = [
    [BOX.x0, BOX.y1, 0], [IN_BOX_X, IN_BOX_Y[2], CLEAR + PAGE.h], [BOARD.x + BOARD.w + 6, BOARD.y + 8, 0], [BOARD.x + BOARD.w + 6, BOARD.y - 14, 0], [BOARD.x, BOARD.y, BOARD.foot + BOARD.h],
  ] as [number, number, number][];
  const flatly = proj(C), across = extent.map((p) => flatly(...p)[0]);
  C.S = (FRAME.width - FRAME.margin * 2) / (Math.max(...across) - Math.min(...across));
  fit(C, extent, FRAME.width / 2, FRAME.height / 2);
  const P = proj(C), g = mk("g", {}, svg), front = facing(C);
  const s: Scene = { stage, svg, C, P, front, g, bag };

  /* the belt */
  block(s, g, BELT.x0, BELT.y0, 0, BELT.x1, BELT.y1, BELT.z, 4, 1.4);
  const slats: string[] = [];
  for (let x = BELT.x0 + 14; x < BELT.x1 - 8; x += 16) slats.push(seg(P(x, BELT.y0 + 4, BELT.z), P(x, BELT.y1 - 4, BELT.z)));
  mk("path", { class: "nf lo", d: slats.join("") }, g);

  /* the file box, whose near walls are painted over the pages inside it */
  const { x0, x1, y0, y1, h, wall } = BOX;
  const outer = rrect(x0, y0, x1, y1, 3), mouth = rrect(x0 + wall, y0 + wall, x1 - wall, y1 - wall, 2);
  mk("path", { class: "sil", d: poly(hull(ringAt(P, outer, h).concat(ringAt(P, outer, 0)))) }, g);
  hollow(s, g, x0 + wall, y0 + wall, x1 - wall, y1 - wall, 3, h);
  const boxed = mk("g", {}, g);
  const rim = run(mouth, front), side = run(outer, front);
  mk("path", { class: "fo", d: poly([...ringAt(P, rim, h), ...ringAt(P, side, h).reverse()]) }, g);
  mk("path", { class: "fo", d: poly([...ringAt(P, side, h), ...ringAt(P, side, 0).reverse()]) }, g);
  mk("path", { class: "nf sil", d: open([...ringAt(P, side, h).slice(0, 1), ...ringAt(P, side, 0), ...ringAt(P, side, h).slice(-1)]) }, g);
  mk("path", { class: "nf", d: open(ringAt(P, rim, h)) }, g);
  mk("path", { class: "nf sil", d: open(ringAt(P, side, h)) }, g);
  const label = facingLeft(y1, x0 + 17, 14);
  mk("path", { class: "nf", d: marks(P, label, [card(0, 0, 36, 20, 2)[0]]) + writing(P, label, 7, 13, [22, 14], 6) }, g);

  /* the reader: pages go in behind it, show in its window, and come out of its right side */
  const before = mk("g", {}, g);
  const reader = block(s, g, READER.x0, READER.y0, 0, READER.x1, READER.y1, READER.h, 5, 1.8);
  const exit = facingRight(READER.x1, LANE + 12, BELT.z);
  mk("path", { d: poly(onPlate(P, exit, rrect(0, 0, 24, PAGE.h + 8, 2))) }, reader.g);
  const face = facingLeft(READER.y1, READER.x0), pane: Ring = card(WINDOW.u0, WINDOW.v0, WINDOW.u1, WINDOW.v1, 5)[0], glass = poly(onPlate(P, face, pane));
  mk("path", { d: glass }, reader.g);
  const id = `whitlock-line-${++clips}`;
  mk("path", { d: glass }, mk("clipPath", { id }, reader.g));
  const inside = mk("g", { "clip-path": `url(#${id})` }, reader.g);
  const scan = mk("path", { class: "nf scan", d: seg(P(SCAN, LANE, 0), P(SCAN, LANE, READER.h)) }, inside);
  mk("path", { class: "nf sil", d: glass }, reader.g);
  const lamp = mk("path", { class: "sil", d: marks(P, face, [round(33, 82, 2.6)]) }, reader.g);
  mk("path", { class: "nf lo", d: writing(P, face, 20, 9, [26], 1) }, reader.g);
  const after = mk("g", {}, g);

  /* the board */
  block(s, g, BOARD.x - 6, BOARD.y - 14, 0, BOARD.x + BOARD.w + 6, BOARD.y + 8, BOARD.foot, 4, 1.4);
  const at = facingLeft(BOARD.y, BOARD.x, BOARD.foot);
  plateIn(s, g, at, ...card(0, 0, BOARD.w, BOARD.h, 5, 1.6), 5);
  const sheet = sheetFor(outcome, s, at);
  const ink = (list: Ink[]) => { const el = mk("g", {}, g); list.forEach((k) => mk("path", { class: k.cls, d: k.d }, el)); return el; };
  ink(sheet.head);
  const results = [...sheet.parts, ...(sheet.end ? [sheet.end] : [])].map(ink);

  const pages = Array.from({ length: PAGES }, (_, i) => {
    const waiting = pageIn(before), seen = pageIn(inside), read = pageIn(after);
    drawPage(s, waiting, i, 0, Infinity);
    return { waiting, seen, read, home: before as Element };
  });
  // the last page is the furthest back, so it is painted first
  [...pages].reverse().forEach((p) => [p.waiting, p.seen, p.read].forEach((k) => k.g.parentNode?.appendChild(k.g)));
  inside.appendChild(scan);

  const draw = (times: number[], shown: number) => {
    let reading = false;
    pages.forEach((p, i) => {
      const { x, y, z } = poseOf(i, times[i]), end = x + PAGE.w, out = end > READER.x1, within = end > READER.x0 && x < READER.x1;
      const home = x === IN_BOX_X && z < CLEAR ? boxed : before;
      if (home !== p.home) { p.home = home; pages.slice().reverse().forEach((q) => q.home === home && home.appendChild(q.waiting.g)); }
      show(p.waiting.g, !out);
      show(p.seen.g, within);
      show(p.read.g, out && x < GONE);
      if (!out) slide(s, p.waiting.g, x, y, z);
      if (within) {
        drawPage(s, p.seen, i, 0, SCAN - x);
        slide(s, p.seen.g, x, y, z);
        reading ||= x < SCAN && end > SCAN;
      }
      if (out && x < GONE) {
        drawPage(s, p.read, i, Math.max(0, READER.x1 - x), 0);
        slide(s, p.read.g, x, y, z);
      }
    });
    light(lamp, reading);
    light(scan, reading);
    results.forEach((el, i) => {
      const t = times[Math.min(i, PAGES - 1)], lands = STEP_2 + i * LAND.every + LAND.shows;
      const k = through(t, lands, LAND.fade) * shown;
      el.setAttribute("opacity", k.toFixed(3));
      el.setAttribute("transform", `translate(0 ${((1 - k) * 10).toFixed(2)})`);
    });
  };

  /* ---------- the clock ---------- */

  let t = 0, playing = true, still = true;
  const rate = spring(1, { eps: 0.002 }), pan = [0, 0].map(() => spring(0, { k: 40, c: 13, eps: 0.2 }));
  const phone = matchMedia("(max-width: 720px)");
  const stations = [IN_BOX_X + 80, (READER.x0 + READER.x1) / 2, BOARD.x + BOARD.w / 2 - 10].map((x) => {
    const [u, v] = P(x, LANE, 44);
    return [clamp(u - PHONE.width / 2, 0, FRAME.width - PHONE.width), clamp(v - PHONE.height / 2, 0, FRAME.height - PHONE.height)];
  });
  const stepAt = () => (t < STEP_1 ? 0 : t < STEP_2 ? 1 : 2);

  const board = register(stage, (dt) => {
    const calm = reducedMotion(), moving = playing && !calm;
    const slowing = stepS(rate, dt);
    if (moving) { still = false; t = (t + dt * 1000 * rate.x) % (STEP_3 + CLEARING); }
    const step = stepAt();
    pan.forEach((p, k) => { p.t = stations[step][k]; });
    const panning = pan.map((p) => stepS(p, dt)).some(Boolean);
    svg.setAttribute("viewBox", phone.matches ? `${pan[0].x.toFixed(1)} ${pan[1].x.toFixed(1)} ${PHONE.width} ${PHONE.height}` : `0 0 ${FRAME.width} ${FRAME.height}`);
    if (calm && still) { draw(STILL, 1); onStep(0, 0); return panning; }
    draw([t, t, t], 1 - clamp((t - STEP_3) / CLEARING, 0, 1));
    onStep(step, clamp((t - STARTS[step]) / (STARTS[step + 1] - STARTS[step]), 0, 1));
    return moving || panning || slowing;
  });
  bag.add(board.unregister);
  const onPhone = () => board.wake();
  phone.addEventListener("change", onPhone);
  bag.add(() => phone.removeEventListener("change", onPhone));
  // as with Hairline's own belt, a pointer resting on it slows it down enough to read
  bag.on(stage, "pointerenter", (e) => { if (e.pointerType === "mouse") { rate.t = 0.35; board.wake(); } });
  bag.on(stage, "pointerleave", () => { rate.t = 1; board.wake(); });

  return {
    // with motion off, a step is shown as it ends
    go: (step) => { still = false; t = reducedMotion() ? STARTS[step + 1] - 1 : STARTS[step]; board.wake(); },
    play: (on) => { playing = on; board.wake(); },
    destroy: bag.dispose,
  };
}
