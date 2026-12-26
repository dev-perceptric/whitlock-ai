import { mk } from "../stage";
import { answerByPick, block, corners, facingLeft, light, loop, marks, parts, plateIn, card, scene, slide, writing, arc, type Mount } from "../shapes";
import { open, type Vec2 } from "../iso";

/** A list of the best tools: three plinths, each with a sign. The one you point at rises. */

const W = 40, D = 34, GAP = 5, HEIGHTS = [26, 44, 14];
const SIGN = 32, THICK = 6, UP = 12, REST = 1, STEP_MS = 40;
const left = (i: number) => i * (W + GAP);
const TICK: Vec2[] = [[9, 16], [14, 10.5], [23, 21.5]];
const LENS = { u: 14.5, v: 17.5, r: 6.5 };

export const podium: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(0, 0, 0, left(2) + W, D, Math.max(...HEIGHTS) + SIGN + UP));
  const { P, g } = s;
  const cols = HEIGHTS.map((h, i) => {
    const x = left(i), base = block(s, g, x, 0, 0, x + W, D, h, 3, 1.3);
    const sign = mk("g", {}, g), at = facingLeft(D / 2 + THICK / 2, x + (W - SIGN) / 2, h);
    const face = plateIn(s, sign, at, ...card(0, 0, SIGN, SIGN, 6, 1.4), THICK);
    const line = (pts: Vec2[]) => open(pts.map(([u, v]) => P(...at(u, v, 0))));
    const symbol = [
      writing(P, at, 7, 23, [18, 18, 11], 7),
      line(TICK),
      marks(P, at, [loop(arc(LENS.u, LENS.v, LENS.r, 0, 342, 18))]) + line([[19.3, 12.7], [24.5, 7.5]]),
    ][i];
    mk("path", { class: "nf", d: symbol }, sign);
    return { base, face, sign, centre: P(...at(SIGN / 2, SIGN / 2, 0)) };
  });
  const go = parts(s, HEIGHTS.map((_, i) => (i === REST ? UP / 2 : 0)), (i, v) => slide(s, cols[i].sign, 0, 0, v));
  const choose = (k: number) => {
    const at = k < 0 ? REST : k;
    cols.forEach((c, i) => light(c.base.sil, i === at));
    go((i) => (i !== at ? 0 : k < 0 ? UP / 2 : UP), (i) => Math.abs(i - at) * STEP_MS);
  };
  choose(-1);
  return answerByPick(s, cols.map((c) => c.centre), [0, 2], choose);
};
