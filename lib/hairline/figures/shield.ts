import { type Vec2 } from "../iso";
import { answerByNearing, arc, block, corners, cutout, cutoutIn, disc, facingLeft, follow, light, outline, putCutout, scene, slide, type Mount } from "../shapes";

/** Guarantee: a shield in front of the debt. Come near and it closes up to it. */

const W = 74, H = 86, THICK = 7, SHOULDER = 62;
const COINS = 7, R = 17, COIN = 6;
const CLOSE = 0, REST = 16, OPEN = 30;

const SIDE = arc(-W / 2 + 4, SHOULDER, W - 4, -61, -2, 14);
const SHIELD = outline(
  [[-W / 2, H], [0, H - 7], [W / 2, H], ...[...SIDE].reverse(), [0, 0], ...SIDE.map(([u, v]): Vec2 => [-u, v])] as Vec2[],
  [4, 8, 4, ...SIDE.map(() => 0), 2, ...SIDE.map(() => 0)],
);

export const shield: Mount = (stage, svg) => {
  const s = scene(stage, svg, [...corners(-W / 2, -26, 0, W / 2, 26 + OPEN, 5), ...corners(-W / 2, 20, 5, W / 2, 26 + OPEN, 5 + H)]);
  const { P, g } = s;
  block(s, g, -W / 2, -26, 0, W / 2, 26 + OPEN, 5, 6, 1.4);
  Array.from({ length: COINS }, (_, i) => disc(s, g, 0, -4, 5 + i * COIN, 5 + (i + 1) * COIN, R, 2));
  const el = cutoutIn(g);
  putCutout(el, cutout(P, facingLeft(24, 0, 5), SHIELD, THICK));
  [el.edge, el.face].forEach((line) => light(line, true));
  const move = follow(s, REST, (y) => slide(s, el.g, 0, y, 0));
  return answerByNearing(s, P(0, 24, 5 + H / 2), OPEN, CLOSE, REST, move);
};
