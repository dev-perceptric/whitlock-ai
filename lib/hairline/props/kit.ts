import { clamp, hull, lerp, poly, r2, seg, type Vec2, type Vec3 } from "../iso";
import { mk } from "../stage";

/**
 * Small objects on a bench, on top of Hairline's engine. Round things are profiles spun around an upright
 * axis, rods have rounded ends, and flat things are the hull of their corners.
 *
 * Every solid is a list of convex pieces. Each piece is painted twice, first as one thick outline and then as
 * one flat fill, so only the outer edge of the whole shape is left and the joins never show.
 */

export const FRAME = { width: 240, height: 300 };
/** Sine of how far above the bench the viewer stands: lower than Hairline's boards, to match the photos. */
const TILT = 0.34;
const LIFT = Math.sqrt(1 - TILT * TILT);
const SCALE = 1.4;
const FLOOR: Vec2 = [120, 286];
const ROUND = 30;

export type Move = (p: Vec3) => Vec3;
export type Piece = Vec2[];
export type Pose = {
  /** 0 at rest, 1 when the act is finished. */
  act: number;
  /** Seconds the act has been running, for parts that keep going. */
  time: number;
};
/** Sets the parts for a pose. */
export type Draw = (pose: Pose) => void;
export type Prop = (svg: Element) => Draw;

export const still: Move = (p) => p;
/** World to screen: x runs right, y comes toward the viewer, z is up. */
export const at = ([x, y, z]: Vec3): Vec2 => [FLOOR[0] + SCALE * x, FLOOR[1] + SCALE * (y * TILT - z * LIFT)];

/** How far a part has got when it starts at `from` and ends at `to` within the act, eased at both ends. */
export const during = (act: number, from: number, to: number) => {
  const t = clamp((act - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/* ---------- moves ---------- */

export const shift = (x: number, y: number, z: number): Move => (p) => [p[0] + x, p[1] + y, p[2] + z];
export const sized = (k: number): Move => ([x, y, z]) => [x * k, y * k, z * k];
/** Turns around the upright axis; a positive angle turns the front toward the viewer's right. */
export const turn = (a: number): Move => {
  const c = Math.cos(a), s = Math.sin(a);
  return ([x, y, z]) => [x * c + y * s, y * c - x * s, z];
};
/** Leans left or right in the plane of the screen. */
export const lean = (a: number): Move => {
  const c = Math.cos(a), s = Math.sin(a);
  return ([x, y, z]) => [x * c + z * s, y, z * c - x * s];
};
/** Runs moves in order, the first one first. */
export const chain = (...moves: Move[]): Move => (p) => moves.reduce((q, m) => m(q), p);

/* ---------- solids ---------- */

/** A profile of [radius, height] pairs spun around an upright axis, from the bottom up. */
export function spun(m: Move, profile: Vec2[], squash = 1): Piece[] {
  const rings = profile.map(([r, z]) =>
    Array.from({ length: ROUND }, (_, i): Vec2 => {
      const a = (i / ROUND) * Math.PI * 2;
      return at(m([r * Math.cos(a), r * Math.sin(a) * squash, z]));
    }),
  );
  return rings.slice(1).map((ring, i) => hull(ring.concat(rings[i])));
}

function round(m: Move, c: Vec3, r: number): Piece {
  const [x, y] = at(m(c));
  return Array.from({ length: ROUND }, (_, i): Vec2 => {
    const a = (i / ROUND) * Math.PI * 2;
    return [x + r * SCALE * Math.cos(a), y + r * SCALE * Math.sin(a)];
  });
}
export const ball = (m: Move, c: Vec3, r: number): Piece[] => [round(m, c, r)];
/** A rounded rod through the points, one radius each. */
export function limb(m: Move, points: Vec3[], radii: number[]): Piece[] {
  const ends = points.map((p, i) => round(m, p, radii[i]));
  return ends.slice(1).map((e, i) => hull(e.concat(ends[i])));
}
/** Everything between a set of corners. */
export const wrap = (m: Move, corners: Vec3[]): Piece[] => [hull(corners.map((c) => at(m(c))))];
export const box = (m: Move, [x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3): Piece[] =>
  wrap(m, [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z): Vec3 => [x, y, z]))));

/* ---------- ink ---------- */

export const line = (m: Move, points: Vec3[]) => points.slice(1).map((p, i) => seg(at(m(points[i])), at(m(p)))).join("");
/** A smooth run through a function of 0 to 1. */
export const curve = (m: Move, f: (t: number) => Vec3, steps = 14) =>
  "M" + Array.from({ length: steps + 1 }, (_, i) => at(m(f(i / steps))).map(r2).join(" ")).join("L");
/** Part of the way round a spun shape; 90 degrees faces the viewer. */
export const band = (m: Move, r: number, z: number, from = 10, to = 170, squash = 1) =>
  curve(m, (t) => {
    const a = (lerp(from, to, t) * Math.PI) / 180;
    return [r * Math.cos(a), r * Math.sin(a) * squash, z];
  }, Math.max(14, Math.round(Math.abs(to - from) / 8)));

export type Part = { set(pieces: Piece[]): void; show(on: boolean): void };
/** A solid: `kind` picks its fill in the stylesheet, "ink", "paper" or "tape". */
export function part(svg: Element, kind = ""): Part {
  const g = mk("g", { class: `p ${kind}`.trim() }, svg);
  const edge = mk("path", { class: "p-edge" }, g), fill = mk("path", { class: "p-fill" }, g);
  return {
    set: (pieces) => {
      const d = pieces.map(poly).join("");
      edge.setAttribute("d", d);
      fill.setAttribute("d", d);
    },
    show: (on) => g.setAttribute("visibility", on ? "visible" : "hidden"),
  };
}
export function strokes(svg: Element, kind = ""): (...d: string[]) => void {
  const p = mk("path", { class: `p-line ${kind}`.trim() }, svg);
  return (...d) => p.setAttribute("d", d.join(""));
}

/* ---------- the bench ---------- */

/** How high the bench is, and how far it reaches to each side and to the front. */
export const BENCH = { top: 34, across: 80, front: 15 };

export function bench(svg: Element): void {
  const { top, across, front } = BENCH, y = front, inner = across - 4;
  part(svg).set(box(still, [-inner, -front, 0], [inner, front - 2, top - 4]));
  strokes(svg, "p-soft")(
    ...[-1, 0, 1].map((k) => {
      const c = k * 49, w = 20;
      return line(still, [[c - w, y - 2, 6], [c + w, y - 2, 6], [c + w, y - 2, top - 10], [c - w, y - 2, top - 10], [c - w, y - 2, 6]]);
    }),
  );
  part(svg).set(box(still, [-across, -front - 1, top - 4], [across, front, top]));
  strokes(svg)(line(still, [[-across, front, top], [across, front, top]]));
}
/** Stands something on the bench. */
export const onBench = (x: number, y = 0): Move => shift(x, y, BENCH.top);
