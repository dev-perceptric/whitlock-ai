import { lerp, open, poly, type Vec3 } from "../iso";
import { mk } from "../stage";
import { answerAcross, block, corners, flat, follow, light, scene, slide, writing, type Mount } from "../shapes";

/** Client update: a note folded into a paper plane, on its way to the client. */

const DESK = { w: 76, d: 84, h: 4 };
const NOSE: Vec3 = [0, -30, 4], TAIL: Vec3 = [0, 22, 6], KEEL: Vec3 = [0, 20, -9], LEFT: Vec3 = [-24, 24, 10], RIGHT: Vec3 = [24, 24, 10];
const FROM: Vec3 = [38, 66, 22], TO: Vec3 = [38, -14, 66];
const REST = 45, SAG = 14;

/** Where the plane is, `t` of the way along its climb. */
const along = (t: number): Vec3 => [lerp(FROM[0], TO[0], t), lerp(FROM[1], TO[1], t), lerp(FROM[2], TO[2], t) - SAG * Math.sin(Math.PI * t)];

export const plane: Mount = (stage, svg) => {
  const ends = [0, 1].flatMap((t) => [NOSE, LEFT, RIGHT, KEEL].map((p): Vec3 => { const o = along(t); return [o[0] + p[0], o[1] + p[1], o[2] + p[2]]; }));
  const s = scene(stage, svg, [...corners(0, 0, 0, DESK.w, DESK.d, DESK.h), ...ends]);
  const { P, g } = s;
  block(s, g, 0, 0, 0, DESK.w, DESK.d, DESK.h, 3, 1.2);
  mk("path", { class: "nf lo", d: writing(P, flat(DESK.h), 10, DESK.d - 10, [34, 56, 56, 46, 56, 56, 30], 10) }, g);
  const trail = mk("path", { class: "nf dash" }, g), craft = mk("g", {}, g);
  const fold = (pts: Vec3[], cls = "sil") => mk("path", { class: cls, d: poly(pts.map((p) => P(...p))) }, craft);
  [fold([NOSE, LEFT, TAIL]), fold([NOSE, TAIL, KEEL]), fold([NOSE, TAIL, RIGHT])].forEach((part) => light(part, true));
  const fly = follow(s, REST, (v) => {
    const t = v / 100, steps = Math.ceil(t * 20), at = along(t);
    slide(s, craft, ...at);
    trail.setAttribute("d", steps < 1 ? "" : open(Array.from({ length: steps + 1 }, (_, i) => { const p = along((t * i) / steps); return P(p[0], p[1] + TAIL[1], p[2]); })));
  });
  return answerAcross(s, 4, 100, REST, fly);
};
