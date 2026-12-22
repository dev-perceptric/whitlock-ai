import { poly, seg } from "../iso";
import { mk } from "../stage";
import { answerByNearing, block, corners, disc, facingLeft, follow, light, marks, onPlate, outline, plateIn, scene, slide, type Mount } from "../shapes";

/** Regulation watch: a government building that runs up its flag when a new rule comes out. */

const W = 112, D = 66, STEPS = 3, RISE = 4, TREAD = 5, COLS = 6, SHAFT = 36, BEAM = 7, PEAK = 20;
const POLE = 34, FLAG = { w: 26, h: 14 };
const DOWN = 1, REST = 9, UP = POLE - FLAG.h - 1;

export const court: Mount = (stage, svg) => {
  const floor = STEPS * RISE, eave = floor + SHAFT, base = STEPS * TREAD - TREAD, top = eave + BEAM + PEAK;
  const s = scene(stage, svg, [...corners(0, 0, 0, W, D, floor), ...corners(W / 2, D / 2, 0, W / 2 + FLAG.w, D / 2, top + POLE)]);
  const { P, g } = s;
  for (let i = 0; i < STEPS; i++) block(s, g, i * TREAD, i * TREAD, i * RISE, W - i * TREAD, D - i * TREAD, (i + 1) * RISE, 1.2, 0.8);
  const x0 = base + 3, x1 = W - base - 3, y0 = base + 3, y1 = D - base - 3;
  block(s, g, x0 + 2, y0, floor, x1 - 2, y1 - 11, eave, 1, 0.8);
  mk("path", { class: "nf", d: marks(P, facingLeft(y1 - 11, 0, floor), [outline([[W / 2 - 6, 0.5], [W / 2 + 6, 0.5], [W / 2 + 6, 24], [W / 2 - 6, 24]], [0.5, 0.5, 2, 2])]) }, g);
  const pitch = (x1 - x0 - 8) / (COLS - 1);
  for (let i = 0; i < COLS; i++) disc(s, g, x0 + 4 + i * pitch, y1 - 4, floor, eave, 3.2, 0);
  block(s, g, x0 - 2, y0 - 2, eave, x1 + 2, y1 + 2, eave + BEAM, 1, 0.8);
  const gable = facingLeft(y1 + 2, x0 - 2, eave + BEAM), span = x1 - x0 + 4, tri = outline([[0, 0], [span, 0], [span / 2, PEAK]], [0.8, 0.8, 1]);
  const roof = plateIn(s, g, gable, tri, null, y1 - y0 + 4);
  mk("path", { class: "nf", d: poly(onPlate(P, gable, tri)) + marks(P, gable, [outline([[13, 3], [span - 13, 3], [span / 2, PEAK - 5]], [0.8, 0.8, 0.8])]) }, roof.g);
  const mid = (y0 + y1) / 2;
  mk("path", { class: "nf sil", d: seg(P(W / 2, mid, top - 0.5), P(W / 2, mid, top + POLE)) }, g);
  const flag = plateIn(s, g, facingLeft(mid, W / 2, top), outline([[0, 0], [FLAG.w, 0], [FLAG.w, FLAG.h], [0, FLAG.h]], [0.6, 2, 2, 0.6]), null, 0.8);
  light(flag.sil, true);
  const raise = follow(s, REST, (z) => slide(s, flag.g, 0, 0, z));
  return answerByNearing(s, P(W / 2, D, eave), DOWN, UP, REST, raise);
};
