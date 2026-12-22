import { Cam, clamp, facing, fillet, fit, hull, lerp, open, poly, prism, proj, r2, rad, ringAt, rings, rrect, run, seg, type Camera, type PrismPaths, type Projector, type Ring, type Sample, type Vec2, type Vec3 } from "./iso";
import { spring, stepS, tdone, tset, tval, tween } from "./motion";
import { disposer, mk, pointer, put, register, solid, type Disposer, type Solid, type Tour } from "./stage";

/** The shapes and answers Whitlock's own figures share, on top of Hairline's engine. */

export type Figure = {
  /** Where the unseen pointer goes when nobody is touching the figure. */
  tour: Tour;
  destroy(): void;
};
export type Mount = (stage: HTMLElement, svg: SVGSVGElement) => Figure;

/** Where a flat part stands in the world: across, up, and out of its face. */
export type Place = (u: number, v: number, w: number) => Vec3;

export type Scene = {
  stage: HTMLElement;
  svg: SVGSVGElement;
  C: Camera;
  P: Projector;
  front: (q: Sample) => boolean;
  g: SVGGElement;
  bag: Disposer;
};

const VIEW_AZIMUTH = 45;
const VIEW_TILT = 0.5;
const CENTRE: Vec2 = [200, 160];
/** How much of the 400 by 320 frame a drawing may fill. */
const ROOM = { width: 330, height: 280 };
/** Toward the viewer, for the view above: a face whose normal agrees with it can be seen. */
const DEPTH = Math.sqrt(1 - VIEW_TILT * VIEW_TILT);
const EYE: Vec3 = [DEPTH * Math.SQRT1_2, DEPTH * Math.SQRT1_2, VIEW_TILT];

/** Sets the camera so everything in `extent`, the far ends of the motion included, fills the middle of the frame. */
export function scene(stage: HTMLElement, svg: SVGSVGElement, extent: Vec3[]): Scene {
  const C = Cam(VIEW_AZIMUTH, VIEW_TILT, 1), at = proj(C);
  const seen = extent.map((p) => at(...p)), span = (k: 0 | 1) => Math.max(...seen.map((p) => p[k])) - Math.min(...seen.map((p) => p[k]));
  C.S = Math.min(ROOM.width / span(0), ROOM.height / span(1));
  fit(C, extent, ...CENTRE);
  const bag = disposer();
  bag.add(() => svg.replaceChildren());
  return { stage, svg, C, P: proj(C), front: facing(C), g: mk("g", {}, svg), bag };
}

/** The eight corners of a box, for a scene's extent. */
export const corners = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Vec3[] =>
  [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z): Vec3 => [x, y, z])));

/* ---------- parts ---------- */

/** A rounded block standing on the ground plane. */
export function block(s: Scene, parent: Element, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r = 2, bevel = 1): Solid {
  const el = solid(parent);
  const [ring, inner] = rings(x0, y0, x1, y1, r, bevel);
  put(el, prism(s.P, s.front, ring, inner, z0, z1));
  return el;
}

/** A plate facing the viewer's left, its face at depth y. */
export const facingLeft = (y: number, x = 0, z = 0): Place => (u, v, w) => [x + u, y + w, z + v];
/** A plate facing the viewer's right, its face at x; across runs from the near corner back. */
export const facingRight = (x: number, y = 0, z = 0): Place => (u, v, w) => [x + w, y - u, z + v];
/** Something lying flat at height z. */
export const flat = (z: number): Place => (u, v, w) => [u, v, z + w];

export const seen = (at: Place, u: number, v: number, w: number) => {
  const o = at(0, 0, 0), n = at(u, v, w);
  return (n[0] - o[0]) * EYE[0] + (n[1] - o[1]) * EYE[1] + (n[2] - o[2]) * EYE[2] > 1e-6;
};
export const onPlate = (P: Projector, at: Place, ring: readonly Sample[], w = 0): Vec2[] => ring.map((q) => P(...at(q.u, q.v, w)));

/** A thin plate in any position: its outline, and one crease inside the edges that catch the light. */
export function plate(P: Projector, at: Place, ring: Ring, inner: Ring | null, thick: number): PrismPaths {
  const near = seen(at, 0, 0, 1) ? 0 : -thick;
  return {
    sil: poly(hull(onPlate(P, at, ring, 0).concat(onPlate(P, at, ring, -thick)))),
    crease: inner ? open(onPlate(P, at, run(inner, (q) => seen(at, q.nu, q.nv, 0)), near)) : "",
  };
}
/** A rectangular plate's outline and its crease. */
export const card = (u0: number, v0: number, u1: number, v1: number, r = 2, bevel = 1): [Ring, Ring] => rings(u0, v0, u1, v1, r, bevel);

/** A ring round any outline, with corners rounded by `rs`; counter-clockwise points. */
export function outline(pts: Vec2[], rs: number[]): Ring {
  const round = fillet(pts, rs, 5).filter((p, i, all) => i === 0 || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 1e-6);
  return round.map((p, i) => {
    const a = round[(i + round.length - 1) % round.length], b = round[(i + 1) % round.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { u: p[0], v: p[1], nu: (b[1] - a[1]) / l, nv: -(b[0] - a[0]) / l };
  });
}

const area = (pts: readonly Vec2[]) => pts.reduce((sum, p, i) => { const q = pts[(i + 1) % pts.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0);

/**
 * A plate whose outline has notches, so a hull would fill them in: a folder
 * with its tab, a speech bubble with its tail. `body` hides what is behind
 * the thickness, `edge` is its far line, and `face` is painted over both.
 */
export function cutout(P: Projector, at: Place, ring: Ring, thick: number): { body: string; edge: string; face: string } {
  const near = onPlate(P, at, ring, 0), far = onPlate(P, at, ring, -thick);
  const turn = Math.sign(area(near)), n = near.length;
  const wind = (pts: Vec2[]) => poly(Math.sign(area(pts)) === turn ? pts : pts.slice().reverse());
  const shows = near.map((p, i) => {
    const q = near[(i + 1) % n], back = [far[i][0] - p[0], far[i][1] - p[1]];
    return turn * ((q[1] - p[1]) * back[0] - (q[0] - p[0]) * back[1]) > 1e-3;
  });
  let body = "", edge = "";
  shows.forEach((on, i) => {
    if (!on) return;
    const j = (i + 1) % n;
    body += wind([near[i], near[j], far[j], far[i]]);
    edge += seg(far[i], far[j]);
    if (!shows[(i + n - 1) % n]) edge += seg(near[i], far[i]);
    if (!shows[j]) edge += seg(near[j], far[j]);
  });
  return { body, edge, face: poly(near) };
}
export type Cutout = { g: SVGGElement; body: SVGPathElement; edge: SVGPathElement; face: SVGPathElement };
export function cutoutIn(parent: Element): Cutout {
  const g = mk("g", {}, parent);
  return { g, body: mk("path", { class: "fo" }, g), edge: mk("path", { class: "nf sil" }, g), face: mk("path", { class: "sil" }, g) };
}
export function putCutout(el: Cutout, c: ReturnType<typeof cutout>) {
  el.body.setAttribute("d", c.body);
  el.edge.setAttribute("d", c.edge);
  el.face.setAttribute("d", c.face);
}

/** A round outline on a plate. */
export const round = (u: number, v: number, r: number): Ring => rrect(u - r, v - r, u + r, v + r, r, 9);
/** A ring from points that are already smooth. */
export const loop = (pts: Vec2[]): Ring => outline(pts, pts.map(() => 0));
/** Points along an arc, in degrees; from a larger angle to a smaller one runs clockwise. */
export const arc = (u: number, v: number, r: number, from: number, to: number, n = 14): Vec2[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = rad(from + ((to - from) * i) / n); return [u + r * Math.cos(a), v + r * Math.sin(a)]; });

/** A place that turns about a hinge running left to right: `deg` 0 lies flat toward the viewer, 90 stands up. */
export const hinged = (x: number, y: number, z: number, deg: number): Place => {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  return (u, v, w) => [x + u, y + v * c - w * s, z + v * s + w * c];
};
/** The same place, turned within its own plane about (u0, v0), which becomes its origin. */
export const turned = (at: Place, u0: number, v0: number, deg: number): Place => {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  return (u, v, w) => at(u0 + u * c - v * s, v0 + u * s + v * c, w);
};

/** An upright cylinder. */
export function disc(s: Scene, parent: Element, x: number, y: number, z0: number, z1: number, r: number, bevel = 1): Solid {
  const el = solid(parent);
  put(el, prism(s.P, s.front, round(x, y, r), bevel ? round(x, y, r - bevel) : null, z0, z1));
  return el;
}
/** A plate drawn once, in one call. */
export function plateIn(s: Scene, parent: Element, at: Place, ring: Ring, inner: Ring | null, thick: number): Solid {
  const el = solid(parent);
  put(el, plate(s.P, at, ring, inner, thick));
  return el;
}
/** A sheet of paper with lines of writing on it. */
export function page(s: Scene, parent: Element, at: Place, w: number, h: number, lengths: number[], lead = 8): Solid {
  const el = plateIn(s, parent, at, ...card(0, 0, w, h, 2.5, 1.2), 1.6);
  mk("path", { class: "nf lo", d: writing(s.P, at, 8, h - 11, lengths, lead) }, el.g);
  return el;
}
/** Outlines drawn on a plate's face. */
export const marks = (P: Projector, at: Place, shapes: Ring[], w = 0) => shapes.map((r) => poly(onPlate(P, at, r, w))).join("");

let clips = 0;
/** The inside of an opening in a standing face: its edge, and the back wall seen through it. */
export function recess(s: Scene, parent: Element, at: Place, ring: Ring, depth: number) {
  const mouth = poly(onPlate(s.P, at, ring)), id = `whitlock-clip-${++clips}`;
  mk("path", { d: mouth }, parent);
  mk("path", { d: mouth }, mk("clipPath", { id }, parent));
  mk("path", { class: "nf lo", d: poly(onPlate(s.P, at, ring, -depth)), "clip-path": `url(#${id})` }, parent);
}
/** The inside of an open box: its mouth, and the far edge of the floor seen through it. */
export function hollow(s: Scene, parent: Element, x0: number, y0: number, x1: number, y1: number, floor: number, rim: number, r = 2) {
  const ring = rrect(x0, y0, x1, y1, r);
  const mouth = poly(ringAt(s.P, ring, rim)), id = `whitlock-clip-${++clips}`;
  mk("path", { d: mouth }, parent);
  mk("path", { d: mouth }, mk("clipPath", { id }, parent));
  mk("path", { class: "nf lo", d: poly(ringAt(s.P, ring, floor)), "clip-path": `url(#${id})` }, parent);
}

/** Lines of writing on a plate: one length per line, top down, `lead` apart; a length of 0 skips a line. */
export function writing(P: Projector, at: Place, u: number, top: number, lengths: number[], lead: number, w = 0): string {
  return lengths.map((len, i) => len === 0 ? "" : seg(P(...at(u, top - i * lead, w)), P(...at(u + len, top - i * lead, w)))).join("");
}

/** Slides a part that keeps its shape. */
export function slide(s: Scene, el: Element, x: number, y: number, z: number) {
  const o = s.P(0, 0, 0), p = s.P(x, y, z);
  el.setAttribute("transform", `translate(${r2(p[0] - o[0])} ${r2(p[1] - o[1])})`);
}

export const light = (el: Element, on: boolean) => el.classList.toggle("hi", on);

/* ---------- answers ---------- */

/** Several parts, each easing to its own target; a part that has not moved is not drawn again. */
export function parts(s: Scene, start: number[], draw: (i: number, v: number) => void) {
  const eases = start.map((v) => tween(v)), drawn = start.map(() => NaN);
  const loop = register(s.stage, (_dt, now) => {
    let moving = false;
    eases.forEach((t, i) => {
      const v = tval(t, now);
      if (v !== drawn[i]) { drawn[i] = v; draw(i, v); }
      moving ||= !tdone(t, now);
    });
    return moving;
  });
  s.bag.add(loop.unregister);
  return (target: (i: number) => number, delay: (i: number) => number = () => 0) => {
    const now = performance.now();
    eases.forEach((t, i) => tset(t, target(i), now, delay(i)));
    loop.wake();
  };
}

/** One value that follows the pointer on a spring. */
export function follow(s: Scene, start: number, draw: (v: number) => void) {
  const sp = spring(start);
  let drawn = NaN;
  const loop = register(s.stage, (dt) => {
    const moving = stepS(sp, dt);
    if (sp.x !== drawn) { drawn = sp.x; draw(sp.x); }
    return moving;
  });
  s.bag.add(loop.unregister);
  return (target: number) => { sp.t = target; loop.wake(); };
}

/** Which resting place is nearest the pointer. Resting places never move, so the choice can't flicker. */
export const nearest = (at: readonly Vec2[], p: Vec2) => {
  const far = at.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]));
  return far.indexOf(Math.min(...far));
};
/** 1 when the pointer is on `at`, 0 once it is `reach` away. */
export const closeness = (p: Vec2, at: Vec2, reach: number) => clamp(1 - Math.hypot(p[0] - at[0], p[1] - at[1]) / reach, 0, 1);

export function answer(s: Scene, tour: Tour, move: (p: Vec2) => void, leave: () => void): Figure {
  s.bag.add(pointer(s.stage, { move, leave }));
  return { tour, destroy: s.bag.dispose };
}

/** A figure whose parts are picked one at a time. `choose(-1)` is rest. */
export function answerByPick(s: Scene, at: readonly Vec2[], stops: number[], choose: (i: number) => void): Figure {
  let picked = -1;
  const pick = (i: number) => { if (i !== picked) choose((picked = i)); };
  return answer(s, [...stops.map((i) => at[i]), null], (p) => pick(nearest(at, p)), () => pick(-1));
}

const NEARBY = 130;
/** A figure that answers how close the pointer is: `far` out of reach, `near` on its centre. */
export function answerByNearing(s: Scene, centre: Vec2, far: number, near: number, rest: number, to: (v: number) => void): Figure {
  return answer(s, [[centre[0] - NEARBY, centre[1]], centre, null], (p) => to(lerp(far, near, closeness(p, centre, NEARBY))), () => to(rest));
}

const SIDE = 60;
/** A figure that follows the pointer from side to side. */
export function answerAcross(s: Scene, left: number, right: number, rest: number, to: (v: number) => void): Figure {
  const [x0, x1] = [CENTRE[0] - SIDE, CENTRE[0] + SIDE];
  return answer(s, [[x0, CENTRE[1]], [x1, CENTRE[1]], null], (p) => to(lerp(left, right, clamp((p[0] - x0) / (x1 - x0), 0, 1))), () => to(rest));
}
