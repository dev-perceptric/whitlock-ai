import { lerp, poly, rad, rrect, type Vec2, type Vec3 } from "../iso";
import { mk, put, solid } from "../stage";
import { answer, card, closeness, corners, follow, light, onPlate, plate, scene, type Mount, type Place } from "../shapes";

/** Dates and obligations: a desk calendar with nothing marked. Come near and the page turns up to the next month. */

const W = 92, H = 68, FOOT = 34, THICK = 1.6;
const LEAN = Math.atan2(FOOT / 2, H), C = Math.cos(LEAN), S = Math.sin(LEAN);
const RIDGE: Vec3 = [0, FOOT / 2, H * C];
const HEADER = 14, COLS = 5, ROWS = 4, DAY = { w: 11, h: 8, dx: 15.6, dy: 11.6, left: 9 };
const MARKED = 12;
const RINGS = [14, 30, 46, 62, 78];
const REST = 16, OPEN = 82;
const REACH = 130;

/** A leaf hung from the ridge, `deg` out from the front; down the page is v. */
const leafAt = (deg: number, side = 1): Place => {
  const a = LEAN + rad(deg), c = Math.cos(a), s = Math.sin(a);
  return (u, v, w) => [u, RIDGE[1] + side * (v * s + w * c), RIDGE[2] - v * c + w * s];
};

export const calendar: Mount = (stage, svg) => {
  const s = scene(stage, svg, [...corners(0, 0, 0, W, FOOT, RIDGE[2] + 4), leafAt(OPEN)(0, H, 0), leafAt(OPEN)(W, H, 0)]);
  const { P, g } = s;
  const [ring, inner] = card(0, 0, W, H, 4, 1.6);
  const days = Array.from({ length: COLS * ROWS }, (_, i) => {
    const u = DAY.left + (i % COLS) * DAY.dx, v = HEADER + 6 + Math.floor(i / COLS) * DAY.dy;
    return rrect(u, v, u + DAY.w, v + DAY.h, 1.6, 3);
  });
  const heading = rrect(DAY.left, 7, DAY.left + 34, 12, 2.4, 4);
  const grid = (at: Place) => [heading, ...days].map((r) => poly(onPlate(P, at, r))).join("");

  mk("path", { class: "sil", d: poly(rrect(0, 0, W, FOOT, 3).map((q) => P(q.u, q.v, 0))) }, g);
  put(solid(g), plate(P, leafAt(0, -1), ring, null, THICK));
  const next = solid(g), still = leafAt(0);
  put(next, plate(P, still, ring, inner, THICK));
  mk("path", { class: "nf lo", d: grid(still) }, next.g);
  mk("path", { class: "nf", d: poly(onPlate(P, still, days[MARKED])) }, next.g);

  const page = solid(g), marks = mk("path", { class: "nf lo" }, page.g);
  light(page.sil, true);
  mk("path", { d: RINGS.map((u) => poly(rrect(u - 1.4, -4, u + 1.4, 5, 1.4, 4).map((q) => P(...still(q.u, q.v, 1.5))))).join(""), class: "sil" }, g);
  const turn = follow(s, REST, (deg) => {
    const at = leafAt(deg);
    put(page, plate(P, at, ring, inner, 0.8));
    marks.setAttribute("d", grid(at));
  });
  const centre = P(...still(W / 2, H / 2, 0)), away: Vec2 = [centre[0] - REACH, centre[1]];
  return answer(s, [away, centre, null], (p) => turn(lerp(0, OPEN, closeness(p, centre, REACH))), () => turn(REST));
};
