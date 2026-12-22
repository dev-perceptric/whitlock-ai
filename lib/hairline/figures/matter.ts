import { lerp, poly, rad, rrect, type Vec2, type Vec3 } from "../iso";
import { mk, put, solid } from "../stage";
import { answer, block, card, closeness, corners, follow, hollow, light, onPlate, plate, scene, type Mount, type Place } from "../shapes";

/** Matters: an empty briefcase. The closer you come, the wider it opens. */

const W = 96, D = 62, BASE = 15, LID = 9;
const WALL = 4, FLOOR = 3;
const SHUT = 14, REST = 60, OPEN = 104;
/** Past this angle the viewer sees the lining instead of the lid's top. */
const LINING_SHOWS = 39.3;
const REACH = 130;
const HANDLE = { half: 15, out: 9, bar: 3.2, low: 6.4, high: 9.6 };
const CLASPS = [18, W - 26], CLASP = { w: 8, h: 6 };

/** The lid at `deg` open, hinged along the back of the base. */
const lidAt = (deg: number): Place => {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  return (u, v, w) => [u, v * c - w * s, BASE + v * s + w * c];
};

export const matter: Mount = (stage, svg) => {
  const swing = [SHUT, REST, OPEN].flatMap((deg) => [0, W].flatMap((u) => [0, LID].map((w): Vec3 => lidAt(deg)(u, D, w))));
  const s = scene(stage, svg, [...corners(0, 0, 0, W, D + HANDLE.out, BASE), ...swing]);
  const { P, g } = s;

  const behind = mk("g", {}, g);
  block(s, g, 0, 0, 0, W, D, BASE, 5, 1.6);
  hollow(s, g, WALL, WALL, W - WALL, D - WALL, FLOOR, BASE, 4);
  const { half, out, bar, low, high } = HANDLE;
  block(s, g, W / 2 - half, D - 1, low, W / 2 + half, D + out, high, 4, 1);
  mk("path", { d: poly(rrect(W / 2 - half + bar, D + 0.5, W / 2 + half - bar, D + out - bar, 2.4).map((q) => P(q.u, q.v, high))) }, g);
  for (const x of CLASPS) {
    const at: Place = (u, v, w) => [x + u, D + 1 + w, BASE - CLASP.h + v];
    put(solid(g), plate(P, at, ...card(0, 0, CLASP.w, CLASP.h, 1.2, 0.8), 1));
  }
  const ahead = mk("g", {}, g);

  const lid = solid(behind), lining = mk("path", { class: "nf lo" }, lid.g), pocket = mk("path", { class: "nf" }, lid.g);
  light(lid.sil, true);
  const [ring, inner] = card(0, 0, W, D, 5, 1.6);
  const liningRing = rrect(WALL, WALL, W - WALL, D - WALL, 4), pocketRing = rrect(WALL + 6, WALL + 4, W - WALL - 6, D * 0.55, 2.5);
  const open = follow(s, REST, (deg) => {
    const at = lidAt(deg), inside = deg > LINING_SHOWS;
    put(lid, plate(P, (u, v, w) => at(u, v, w + LID), ring, inner, LID));
    (inside ? behind : ahead).appendChild(lid.g);
    lining.setAttribute("d", inside ? poly(onPlate(P, at, liningRing)) : "");
    pocket.setAttribute("d", inside ? poly(onPlate(P, at, pocketRing)) : "");
  });
  const centre = P(W / 2, D / 2, BASE), away: Vec2 = [centre[0] - REACH, centre[1] + 20];
  return answer(s, [away, centre, null], (p) => open(lerp(SHUT, OPEN, closeness(p, centre, REACH))), () => open(REST));
};
