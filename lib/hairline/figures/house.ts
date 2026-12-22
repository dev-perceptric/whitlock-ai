import { poly } from "../iso";
import { mk } from "../stage";
import { answerByNearing, block, corners, facingLeft, facingRight, follow, hollow, light, marks, onPlate, outline, plateIn, scene, slide, card, type Mount } from "../shapes";

/** Lease abstract: a building whose roof lifts, so the terms inside can be seen. */

const W = 74, D = 58, H = 34, WALL = 4, EAVE = 4, RIDGE = 28;
const SHUT = 0, REST = 10, OPEN = 32;

export const house: Mount = (stage, svg) => {
  const s = scene(stage, svg, [...corners(-EAVE, -EAVE, 0, W + EAVE, D + EAVE, H), [0, D / 2, H + RIDGE + OPEN], [W, D / 2, H + RIDGE + OPEN]]);
  const { P, g } = s;
  block(s, g, 0, 0, 0, W, D, H, 1.5, 1);
  hollow(s, g, WALL, WALL, W - WALL, D - WALL, 2, H, 1);
  const front = facingLeft(D), side = facingRight(W, D);
  mk("path", { class: "nf", d: marks(P, front, [card(30, 0.6, 44, 23, 1.5)[0], card(9, 10, 22, 23, 1.5)[0], card(52, 10, 65, 23, 1.5)[0]]) }, g);
  mk("path", { class: "nf lo", d: marks(P, side, [card(10, 10, 24, 23, 1.5)[0], card(34, 10, 48, 23, 1.5)[0]]) }, g);
  const gable = outline([[-EAVE, 0], [D + EAVE, 0], [D / 2, RIDGE]], [1.2, 1.2, 2]), end = facingRight(W + EAVE, D, H);
  const roof = plateIn(s, g, end, gable, null, W + 2 * EAVE);
  mk("path", { class: "nf", d: poly(onPlate(P, end, gable)) }, roof.g);
  light(roof.sil, true);
  const lift = follow(s, REST, (z) => slide(s, roof.g, 0, 0, z));
  return answerByNearing(s, P(W / 2, D / 2, H), SHUT, OPEN, REST, lift);
};
