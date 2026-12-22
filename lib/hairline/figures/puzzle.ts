import { type Vec2 } from "../iso";
import { answerByNearing, arc, corners, cutout, cutoutIn, flat, follow, light, outline, putCutout, scene, slide, type Mount } from "../shapes";

/** Purchase agreement: the buyer's piece and the seller's. Come near and the deal closes. */

const W = 56, D = 72, THICK = 11;
const KNOB = { x: 9, r: 9, neck: 38 };
const APART = 38, REST = 24, JOINED = 0;

const knob = arc(W + KNOB.x, D / 2, KNOB.r, -180 + KNOB.neck, 180 - KNOB.neck, 24);
const none = knob.map(() => 0);
const LEFT = outline([[0, 0], [W, 0], ...knob, [W, D], [0, D]] as Vec2[], [4, 3, ...none, 3, 4]);
const RIGHT = outline([[W, 0], [2 * W, 0], [2 * W, D], [W, D], ...knob.slice().reverse()] as Vec2[], [3, 4, 4, 3, ...none]);

export const puzzle: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(0, 0, 0, 2 * W + APART, D, THICK));
  const [left, right] = [LEFT, RIGHT].map((ring) => {
    const el = cutoutIn(s.g);
    putCutout(el, cutout(s.P, flat(THICK), ring, THICK));
    return el;
  });
  [right.edge, right.face].forEach((line) => light(line, true));
  const close = follow(s, REST, (x) => {
    slide(s, left.g, (APART - x) / 2, 0, 0);
    slide(s, right.g, (APART + x) / 2, 0, 0);
  });
  return answerByNearing(s, s.P(W + APART / 2, D / 2, THICK), APART, JOINED, REST, close);
};
