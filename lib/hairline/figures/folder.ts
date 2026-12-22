import { lerp, rad, type Vec2, type Vec3 } from "../iso";
import { put, solid } from "../stage";
import { answer, card, closeness, corners, cutout, cutoutIn, facingLeft, follow, light, outline, plate, putCutout, scene, type Mount, type Place } from "../shapes";

/** A folder with nothing in it. It leans open as you come near. */

const W = 104, H = 66, TAB = 9, TAB_FROM = 58, TAB_TO = 96, THICK = 2;
const FRONT_H = 60, SPINE = 5;
const SHUT = 4, REST = 24, OPEN = 72;
const REACH = 130;

const BACK = outline(
  [[0, 0], [W, 0], [W, H], [TAB_TO, H], [TAB_TO - 3, H + TAB], [TAB_FROM + 3, H + TAB], [TAB_FROM, H], [0, H]],
  [2, 2, 4, 1.5, 3, 3, 1.5, 4],
);
/** The front cover, hinged along the bottom and falling toward the viewer. */
const coverAt = (deg: number): Place => {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  return (u, v, w) => [u, SPINE + v * s + w * c, v * c - w * s];
};

export const folder: Mount = (stage, svg) => {
  const swing = [SHUT, OPEN].flatMap((deg) => [0, W].map((u): Vec3 => coverAt(deg)(u, FRONT_H, 0)));
  const s = scene(stage, svg, [...corners(0, 0, 0, W, SPINE, H + TAB), ...swing]);
  const { P, g } = s;
  putCutout(cutoutIn(g), cutout(P, facingLeft(0), BACK, THICK));
  const cover = solid(g), [ring, inner] = card(0, 0, W, FRONT_H, 4, 1.6);
  light(cover.sil, true);
  const open = follow(s, REST, (deg) => put(cover, plate(P, coverAt(deg), ring, inner, THICK)));
  const centre = P(W / 2, SPINE, FRONT_H / 2), away: Vec2 = [centre[0] - REACH, centre[1]];
  return answer(s, [away, centre, null], (p) => open(lerp(SHUT, OPEN, closeness(p, centre, REACH))), () => open(REST));
};
