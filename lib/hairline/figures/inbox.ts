import { answerByPick, block, corners, hollow, light, parts, scene, slide, type Mount } from "../shapes";

/** Inbox: letter trays, all of them clear. The tray you point at slides out to show it. */

const W = 80, D = 84, WALL = 3, TRAY = 10, FLOOR = 2.5;
const TIERS = [0, 24, 48];
/** The uprights stand where a tray still touches them when it is all the way out. */
const POST = { y: 38, w: 2.5, d: 9 };
const OUT = 30, REST = [0, 8, 0], BRIGHT = 1, STEP_MS = 60;

export const inbox: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(-POST.w, 0, 0, W + POST.w, D + OUT, TIERS[TIERS.length - 1] + TRAY));
  const { P, g } = s;
  const top = TIERS[TIERS.length - 1] + TRAY;
  const post = (x: number) => block(s, g, x, POST.y, 0, x + POST.w, POST.y + POST.d, top + 1, 0.8, 0.5);
  post(-POST.w);
  const trays = TIERS.map((z) => {
    const el = block(s, g, 0, 0, z, W, D, z + TRAY, 4, 0);
    hollow(s, el.g, WALL, WALL, W - WALL, D - WALL, z + FLOOR, z + TRAY, 3);
    return el;
  });
  post(W);
  const go = parts(s, REST, (i, v) => slide(s, trays[i].g, 0, v, 0));
  const choose = (k: number) => {
    const at = k < 0 ? BRIGHT : k;
    trays.forEach((t, i) => light(t.sil, i === at));
    go((i) => (k < 0 ? REST[i] : i === k ? OUT : 0), (i) => Math.abs(i - at) * STEP_MS);
  };
  choose(-1);
  return answerByPick(s, TIERS.map((z) => P(W / 2, D, z + TRAY / 2)), [2, 0], choose);
};
