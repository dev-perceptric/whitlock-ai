import { answerByPick, block, corners, disc, light, parts, scene, slide, type Mount } from "../shapes";

/** Medical bills: a stack for each provider. The one you point at opens up to be counted. */

const STACKS = [{ x: 20, y: 22, n: 5 }, { x: 56, y: 18, n: 8 }, { x: 24, y: 60, n: 3 }, { x: 62, y: 56, n: 6 }];
const W = 84, D = 80, BOARD = 5, R = 14.5, COIN = 4.4;
const FAN = 4.6, REST = [0, 1.6, 0, 0], BRIGHT = 1, STEP_MS = 60;

export const coins: Mount = (stage, svg) => {
  const s = scene(stage, svg, [...corners(0, 0, 0, W, D, BOARD), ...STACKS.flatMap((k) => corners(k.x - R, k.y - R, 0, k.x + R, k.y + R, BOARD + k.n * COIN + (k.n - 1) * FAN))]);
  const { P, g } = s;
  block(s, g, 0, 0, 0, W, D, BOARD, 7, 1.6);
  const stacks = STACKS.map(({ x, y, n }) => Array.from({ length: n }, (_, i) => disc(s, g, x, y, BOARD + i * COIN, BOARD + (i + 1) * COIN, R, 2)));
  const go = parts(s, REST, (k, gap) => stacks[k].forEach((c, i) => slide(s, c.g, 0, 0, i * gap)));
  const choose = (k: number) => {
    const at = k < 0 ? BRIGHT : k;
    stacks.forEach((stack, i) => stack.forEach((c) => light(c.sil, i === at)));
    go((i) => (k < 0 ? REST[i] : i === k ? FAN : 0), (i) => (i === at ? 0 : STEP_MS));
  };
  choose(-1);
  return answerByPick(s, STACKS.map((k) => P(k.x, k.y, BOARD + (k.n * COIN) / 2)), [0, 3, 2], choose);
};
