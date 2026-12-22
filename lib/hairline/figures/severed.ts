import { type Vec3 } from "../iso";
import { mk, put, solid } from "../stage";
import { answerByNearing, corners, facingLeft, follow, light, outline, plate, scene, turned, writing, type Mount } from "../shapes";

/** Severance: an agreement coming apart along its cut line. */

const W = 78, H = 50, THICK = 2.4, SLANT = 9;
const SHUT = 0, REST = 9, APART = 24;
const LOW = outline([[0, 0], [W, 0], [W, H - SLANT], [0, H]], [3, 3, 0.8, 0.8]);
const TOP = outline([[0, H], [W, H - SLANT], [W, 2 * H], [0, 2 * H]], [0.8, 0.8, 3, 3]);

export const severed: Mount = (stage, svg) => {
  // The top half tips away as it rises.
  const above = (gap: number) => turned(facingLeft(0, 0, gap * 0.8), 0, H, gap * 0.55);
  const lifted = [0, W].flatMap((u) => [0, H].map((v): Vec3 => above(APART)(u, v, 0)));
  const s = scene(stage, svg, [...corners(0, -THICK, 0, W, 0, 2 * H), ...lifted]);
  const { P, g } = s, at = facingLeft(0);
  const low = solid(g);
  put(low, plate(P, at, LOW, null, THICK));
  mk("path", { class: "nf lo", d: writing(P, at, 10, H - 18, [56, 56], 9) }, g);
  mk("path", { class: "nf", d: writing(P, at, 10, 11, [26], 9) + writing(P, at, 46, 11, [22], 9) }, g);
  const top = solid(g), lines = mk("path", { class: "nf lo" }, top.g), title = mk("path", { class: "nf" }, top.g);
  light(top.sil, true);
  const half = TOP.map((q) => ({ ...q, v: q.v - H }));
  const part = follow(s, REST, (gap) => {
    const place = above(gap);
    put(top, plate(P, place, half, null, THICK));
    title.setAttribute("d", writing(P, place, 10, H - 11, [30], 9));
    lines.setAttribute("d", writing(P, place, 10, H - 21, [56, 56], 9));
  });
  return answerByNearing(s, P(W / 2, 0, H), SHUT, APART, REST, part);
};
