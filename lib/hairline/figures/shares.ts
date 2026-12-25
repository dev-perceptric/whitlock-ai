import { rad, type Vec2 } from "../iso";
import { answerByPick, arc, corners, cutout, cutoutIn, flat, light, loop, parts, putCutout, scene, slide, type Mount } from "../shapes";

/** Shareholder agreement: who owns how much. The share you point at slides out. */

const R = 58, THICK = 15;
/** Where each share starts and ends, in degrees, from the back of the ring to the front. */
const SHARES = [[200, 292], [140, 200], [-68, 20], [20, 140]] as const;
const REST = [0, 0, 0, 9], OUT = 20, BRIGHT = 3, STEP_MS = 40, GAP = 1.6;

export const shares: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(-R - 12, -R - 12, 0, R + 12, R + 12, THICK));
  const { P, g } = s;
  const cuts = SHARES.map(([from, to]) => {
    const mid = rad((from + to) / 2), way: Vec2 = [Math.cos(mid), Math.sin(mid)];
    const el = cutoutIn(g);
    putCutout(el, cutout(P, flat(THICK), loop([[way[0] * GAP, way[1] * GAP], ...arc(way[0] * GAP, way[1] * GAP, R, from + 1, to - 1, 26)] as Vec2[]), THICK));
    return { el, way };
  });
  const go = parts(s, REST, (i, r) => slide(s, cuts[i].el.g, cuts[i].way[0] * r, cuts[i].way[1] * r, 0));
  const choose = (k: number) => {
    const at = k < 0 ? BRIGHT : k;
    cuts.forEach((c, i) => [c.el.edge, c.el.face].forEach((line) => light(line, i === at)));
    go((i) => (k < 0 ? REST[i] : i === k ? OUT : 0), (i) => (i === at ? 0 : STEP_MS));
  };
  choose(-1);
  return answerByPick(s, cuts.map((c) => P(c.way[0] * R * 0.6, c.way[1] * R * 0.6, THICK)), [0, 2, 1], choose);
};
