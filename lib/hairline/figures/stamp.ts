import { mk } from "../stage";
import { answerByNearing, block, card, corners, disc, flat, follow, light, marks, scene, slide, writing, type Mount } from "../shapes";

/** Discovery responses: a stamp over the next request. Come near and it presses down. */

const W = 92, D = 96, PAGE = 5;
const SEAL = { x: 28, y: 50, w: 44, d: 26 };
const PRESSED = 0, REST = 20, HELD = 32;

export const stamp: Mount = (stage, svg) => {
  const { x, y, w, d } = SEAL, cx = x + w / 2, cy = y + d / 2;
  const s = scene(stage, svg, [...corners(0, 0, 0, W, D, PAGE), ...corners(x, y, PAGE, x + w, y + d, PAGE + HELD + 46)]);
  const { P, g } = s, top = flat(PAGE);
  block(s, g, 4, -4, 0, W + 4, D - 4, 2.5, 3, 1);
  block(s, g, 0, 0, 2.5, W, D, PAGE, 3, 1.2);
  mk("path", { class: "nf lo", d: writing(P, top, 10, 36, [72, 60, 72], 9) }, g);
  mk("path", { class: "nf dash", d: marks(P, top, [card(x, y, x + w, y + d, 3)[0]]) }, g);
  const tool = mk("g", {}, g);
  const base = block(s, tool, x, y, PAGE, x + w, y + d, PAGE + 9, 3, 1.4);
  const neck = disc(s, tool, cx, cy, PAGE + 9, PAGE + 30, 5, 0), knob = disc(s, tool, cx, cy, PAGE + 30, PAGE + 42, 10, 2);
  [base, neck, knob].forEach((part) => light(part.sil, true));
  const press = follow(s, REST, (z) => slide(s, tool, 0, 0, z));
  return answerByNearing(s, P(cx, cy, PAGE + 20), HELD, PRESSED, REST, press);
};
