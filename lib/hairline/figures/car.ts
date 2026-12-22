import { hull, open, poly, ringAt, rrect, run, seg } from "../iso";
import { mk, put, solid } from "../stage";
import { answerAcross, block, corners, facingLeft, facingRight, follow, light, marks, outline, plateIn, round, scene, slide, type Mount } from "../shapes";

/** Accident report: a car rolling up to the cone at the scene. */

const ROAD = { w: 150, d: 58, h: 4 }, LANE = 47;
const CAR = { l: 56, w: 27, y: 11, sill: 5, belt: 16, roof: 28 };
const CONE = { x: 131, y: 25, r: 11, h: 27 };
const START = 4, REST = 28, STOP = 58;

export const car: Mount = (stage, svg) => {
  const z = ROAD.h, s = scene(stage, svg, [...corners(0, 0, 0, ROAD.w, ROAD.d, z), ...corners(START, CAR.y, z, STOP + CAR.l, CAR.y + CAR.w, z + CAR.roof)]);
  const { P, g, front } = s;
  block(s, g, 0, 0, 0, ROAD.w, ROAD.d, z, 5, 1.4);
  mk("path", { class: "nf", d: [10, 38, 66, 94, 122].map((x) => seg(P(x, LANE, z), P(x + 15, LANE, z))).join("") }, g);

  const auto = mk("g", {}, g), { l, w, y, sill, belt, roof } = CAR;
  const body = block(s, auto, 0, y, z + sill - 1, l, y + w, z + belt, 5, 1.4);
  const foot = rrect(9, y + 1.5, 44, y + w - 1.5, 4), top = rrect(16, y + 4, 37, y + w - 4, 3), lip = rrect(17, y + 5, 36, y + w - 5, 2);
  const cabin = solid(auto);
  put(cabin, { sil: poly(hull([...ringAt(P, foot, z + belt), ...ringAt(P, top, z + roof)])), crease: open(ringAt(P, run(lip, front), z + roof)) });
  [body, cabin].forEach((part) => light(part.sil, true));
  const side = facingLeft(y + w - 2.4, 0, z), glass = [outline([[15, belt + 1.5], [25, belt + 1.5], [25, roof - 3], [19.5, roof - 3]], [1, 1, 1, 1]), outline([[28, belt + 1.5], [40, belt + 1.5], [35, roof - 3], [28, roof - 3]], [1, 1, 1, 1])];
  mk("path", { class: "nf", d: marks(P, side, glass) }, auto);
  mk("path", { class: "nf", d: marks(P, facingRight(l, y + w, z), [round(6, 11, 2.2), round(w - 6, 11, 2.2)]) }, auto);
  for (const x of [12, 44]) {
    plateIn(s, auto, facingLeft(y + w + 1, 0, z), round(x, 6, 6), null, 3);
    mk("path", { class: "nf", d: marks(P, facingLeft(y + w + 1, 0, z), [round(x, 6, 2.6)]) }, auto);
  }

  const { x, y: cy, r, h } = CONE;
  block(s, g, x - r, cy - r, z, x + r, cy + r, z + 3, 2.5, 1);
  const at = (k: number) => round(x, cy, (r - 2.5) * (1 - k) + 1.4 * k), up = (k: number) => z + 3 + h * k;
  mk("path", { class: "sil", d: poly(hull([...ringAt(P, at(0), up(0)), ...ringAt(P, at(1), up(1))])) }, g);
  mk("path", { class: "nf", d: [0.35, 0.6].map((k) => open(ringAt(P, run(at(k), front), up(k)))).join("") }, g);
  const roll = follow(s, REST, (d) => slide(s, auto, d, 0, 0));
  return answerAcross(s, START, STOP, REST, roll);
};
