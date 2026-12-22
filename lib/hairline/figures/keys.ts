import { type Vec2 } from "../iso";
import { mk } from "../stage";
import { answerByPick, arc, block, corners, cutout, cutoutIn, facingLeft, light, loop, marks, parts, plateIn, card, putCutout, round, scene, turned, type Mount } from "../shapes";

/** Lease renewals: a rack of keys, one per lease. The one you point at swings. */

const W = 118, RAIL = { z: 56, h: 18, thick: 6 }, KEYS = 4, FIRST = 17, PITCH = 28;
const BOW = 9, SHAFT = 2.2, LENGTH = 48, HOOK_Z = RAIL.z + 5;
const REST = [0, -7, 13, 0], SWING = 26, BRUSH = 7, BRIGHT = 2, STEP_MS = 60;

/** A key hanging from the middle of its bow, teeth to the right. */
const KEY = loop([...arc(0, -BOW + 3, BOW, -76, 256, 26), [-SHAFT, -LENGTH], [SHAFT, -LENGTH], [SHAFT, -LENGTH + 3], [8, -LENGTH + 3], [8, -LENGTH + 7], [SHAFT, -LENGTH + 7], [SHAFT, -LENGTH + 11], [6, -LENGTH + 11], [6, -LENGTH + 15], [SHAFT, -LENGTH + 15]] as Vec2[]);
const EYE = round(0, -BOW + 4.6, 4.2);

export const keys: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(-2, -RAIL.thick, HOOK_Z - LENGTH, W + 2, 8, RAIL.z + RAIL.h));
  const { P, g } = s;
  plateIn(s, g, facingLeft(0, 0, RAIL.z), ...card(0, 0, W, RAIL.h, 4, 1.4), RAIL.thick);
  const hung = REST.map((_, i) => {
    const x = FIRST + i * PITCH, el = cutoutIn(g), hole = mk("path", {}, el.g);
    block(s, g, x - 1.6, -1, HOOK_Z - 1, x + 1.6, 8, HOOK_Z + 2, 1.4, 0.6);
    return { x, el, hole };
  });
  const go = parts(s, REST, (i, deg) => {
    const at = turned(facingLeft(5, hung[i].x, HOOK_Z), 0, 0, deg);
    putCutout(hung[i].el, cutout(P, at, KEY, 2));
    hung[i].hole.setAttribute("d", marks(P, at, [EYE]));
  });
  const choose = (k: number) => {
    const at = k < 0 ? BRIGHT : k;
    hung.forEach((h, i) => [h.el.edge, h.el.face].forEach((line) => light(line, i === at)));
    go((i) => (k < 0 ? REST[i] : i === k ? SWING : Math.abs(i - k) === 1 ? Math.sign(i - k) * BRUSH : 0), (i) => Math.abs(i - at) * STEP_MS);
  };
  choose(-1);
  return answerByPick(s, hung.map((h) => P(h.x, 5, HOOK_Z - LENGTH / 2)), [0, 3], choose);
};
