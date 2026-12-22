import { rad } from "../iso";
import { mk, put, solid } from "../stage";
import { answerAcross, block, card, corners, flat, follow, light, plate, scene, writing, type Mount, type Place } from "../shapes";

/** Handbook check: an open handbook. Move across it and the page turns. */

const LEAF = 58, D = 78, COVER = 3, PAGES = 9, SPINE = 2;
const TURNED = 168, REST = 112, FLAT = 12;
const LINES = [38, 38, 26, 38, 38, 30, 38];

export const handbook: Mount = (stage, svg) => {
  const mid = LEAF + SPINE, w = 2 * mid;
  const s = scene(stage, svg, [...corners(-3, -3, 0, w + 3, D + 3, PAGES), [mid, 0, PAGES + LEAF], [mid, D, PAGES + LEAF]]);
  const { P, g } = s;
  block(s, g, -3, -3, 0, w + 3, D + 3, COVER, 4, 1.4);
  for (const x of [0, mid + SPINE]) {
    const half = block(s, g, x, 0, COVER, x + LEAF, D, PAGES, 2, 1);
    mk("path", { class: "nf lo", d: writing(P, flat(PAGES), x + 10, D - 10, LINES, 9.5) }, half.g);
  }
  const leaf = solid(g), lines = mk("path", { class: "nf lo" }, leaf.g), [ring, inner] = card(0, 0, LEAF, D, 2, 1);
  light(leaf.sil, true);
  const turn = follow(s, REST, (deg) => {
    const c = Math.cos(rad(deg)), up = Math.sin(rad(deg));
    const at: Place = (u, v, k) => [mid + u * c - k * up, v, PAGES + 0.6 + u * up + k * c];
    put(leaf, plate(P, at, ring, inner, 0.6));
    lines.setAttribute("d", writing(P, at, 10, D - 10, LINES, 9.5));
  });
  return answerAcross(s, TURNED, FLAT, REST, turn);
};
