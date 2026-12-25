import { answerByPick, block, corners, light, parts, scene, slide, type Mount } from "../shapes";

/** Credit agreement: what is still owed after each repayment. The one you point at lifts. */

const STEPS = 5, W = 24, D = 46, TALL = 80, DROP = 16, BOARD = 5, GAP = 3;
const REST = [0, 0, 9, 0, 0], LIFT = 16, BRIGHT = 2, STEP_MS = 45;
const height = (i: number) => TALL - i * DROP;

export const repayments: Mount = (stage, svg) => {
  const long = STEPS * (W + GAP) + GAP;
  const s = scene(stage, svg, [...corners(0, 0, 0, long, D + GAP + GAP, BOARD), ...REST.flatMap((_, i) => corners(GAP + i * (W + GAP), GAP, BOARD, GAP + i * (W + GAP) + W, GAP + D, BOARD + height(i) + LIFT))]);
  const { P, g } = s;
  block(s, g, 0, 0, 0, long, D + GAP + GAP, BOARD, 5, 1.4);
  const bars = REST.map((_, i) => {
    const x = GAP + i * (W + GAP);
    return block(s, g, x, GAP, BOARD, x + W, GAP + D, BOARD + height(i), 3, 1.4);
  });
  const go = parts(s, REST, (i, z) => slide(s, bars[i].g, 0, 0, z));
  const choose = (k: number) => {
    const at = k < 0 ? BRIGHT : k;
    bars.forEach((b, i) => light(b.sil, i === at));
    go((i) => (k < 0 ? REST[i] : i === k ? LIFT : 0), (i) => Math.abs(i - at) * STEP_MS);
  };
  choose(-1);
  return answerByPick(s, bars.map((_, i) => P(GAP + i * (W + GAP) + W / 2, D, BOARD + height(i) / 2)), [0, 4], choose);
};
