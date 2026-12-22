import { mk, put, solid } from "../stage";
import { answerByNearing, block, card, corners, facingLeft, follow, light, plate, scene, slide, writing, type Mount } from "../shapes";

/** Missing records: a rack of pages with one gone. Come near and it drops back into its place. */

const PAGE = { w: 62, h: 50, thick: 2.4 };
const FIRST = 10, APART = 15, COUNT = 6, GONE = 3;
const SIDE = 7, BASE = 7, W = PAGE.w + 2 * SIDE, D = FIRST * 2 + APART * (COUNT - 1);
const REST = 40, AWAY = 46, HOME = 0;
const LINES = [30, 44, 38, 44, 24];

export const binder: Mount = (stage, svg) => {
  const s = scene(stage, svg, [...corners(0, 0, 0, W, D, BASE + PAGE.h), ...corners(SIDE, FIRST + GONE * APART, BASE, SIDE + PAGE.w, FIRST + GONE * APART, BASE + PAGE.h + AWAY)]);
  const { P, g } = s;
  block(s, g, 0, 0, 0, W, D, BASE, 4, 1.2);
  const pages = Array.from({ length: COUNT }, (_, i) => {
    const el = solid(g), at = facingLeft(FIRST + i * APART, SIDE, BASE);
    put(el, plate(P, at, ...card(0, 0, PAGE.w, PAGE.h, 2.5, 1), PAGE.thick));
    mk("path", { class: "nf lo", d: writing(P, at, 8, PAGE.h - 10, LINES, 8) }, el.g);
    return el;
  });
  const missing = pages[GONE];
  light(missing.sil, true);
  const drop = follow(s, REST, (z) => slide(s, missing.g, 0, 0, z));
  return answerByNearing(s, P(SIDE + PAGE.w / 2, FIRST + GONE * APART, BASE + PAGE.h), AWAY, HOME, REST, drop);
};
