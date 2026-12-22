import { lerp, poly, seg, type Vec2 } from "../iso";
import { mk, put, solid } from "../stage";
import { answer, card, closeness, corners, facingLeft, follow, light, onPlate, outline, plate, scene, slide, writing, type Mount } from "../shapes";

/** Demand letters: a letter not yet written, rising out of its envelope as you come near. */

const W = 116, H = 64, FLAP = 36, THICK = 2.4, NOTCH = 28;
const PAPER = { w: 100, h: 66, thick: 1 };
const TUCKED = 4, REST = 26, OUT = 50;
const REACH = 130;
const LINES = [30, 0, 80, 72, 80, 46];

export const letter: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(0, -THICK, 0, W, 2, TUCKED + OUT + PAPER.h));
  const { P, g } = s;
  const at = facingLeft(0);
  // The flap stands open behind the letter.
  put(solid(g), plate(P, at, outline([[2, H - 1], [W - 2, H - 1], [W / 2, H + FLAP]], [2, 2, 7]), null, 1));
  put(solid(g), plate(P, at, ...card(0, 0, W, H, 3, 1.4), THICK));

  const paper = solid(g), page = facingLeft(1, (W - PAPER.w) / 2, 0);
  light(paper.sil, true);
  put(paper, plate(P, page, ...card(0, 0, PAPER.w, PAPER.h, 2.4, 1.2), PAPER.thick));
  mk("path", { class: "nf", d: writing(P, page, 10, PAPER.h - 11, LINES, 7.5) }, paper.g);

  const pocket = outline([[0, 0], [W, 0], [W, H], [W / 2, H - NOTCH], [0, H]], [3, 3, 2, 5, 2]);
  mk("path", { class: "sil", d: poly(onPlate(P, at, pocket, 2)) }, g);
  mk("path", { class: "nf lo", d: [2, W - 2].map((u) => seg(P(...at(u, 2, 2)), P(...at(W / 2 + (u < W / 2 ? -6 : 6), H - NOTCH - 5, 2)))).join("") }, g);

  const rise = follow(s, REST, (z) => slide(s, paper.g, 0, 0, z));
  const centre = P(W / 2, 0, H), away: Vec2 = [centre[0] - REACH, centre[1] + 40];
  return answer(s, [away, centre, null], (p) => rise(lerp(TUCKED, OUT, closeness(p, centre, REACH))), () => rise(REST));
};
