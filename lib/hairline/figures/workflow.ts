import { seg } from "../iso";
import { mk } from "../stage";
import { answerByPick, block, corners, flat, light, parts, scene, slide, writing, type Mount } from "../shapes";

/** A firm's own workflow: steps joined on a board. Point at one and every step before it is done. */

const W = 112, D = 100, BOARD = 5, TILE = { w: 34, d: 28, h: 7 };
const STEPS = [{ x: 8, y: 10 }, { x: 66, y: 10 }, { x: 66, y: 60 }, { x: 8, y: 60 }];
const LIFT = 18, DONE = 6, REST = [5, 13, 0, 0], BRIGHT = 1, STEP_MS = 60;

export const workflow: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(0, 0, 0, W, D, BOARD + TILE.h + LIFT));
  const { P, g } = s, mid = (k: number) => P(STEPS[k].x + TILE.w / 2, STEPS[k].y + TILE.d / 2, BOARD);
  block(s, g, 0, 0, 0, W, D, BOARD, 7, 1.6);
  const links = STEPS.slice(1).map((_, i) => mk("path", { class: "nf dash", d: seg(mid(i), mid(i + 1)) }, g));
  const tiles = STEPS.map(({ x, y }) => {
    const el = block(s, g, x, y, BOARD, x + TILE.w, y + TILE.d, BOARD + TILE.h, 4, 1.4);
    mk("path", { class: "nf", d: writing(P, flat(BOARD + TILE.h), x + 7, y + TILE.d - 9, [20, 12], 8) }, el.g);
    return el;
  });
  // The nearest tile is painted last.
  g.appendChild(tiles[2].g);
  const go = parts(s, REST, (i, z) => slide(s, tiles[i].g, 0, 0, z));
  const choose = (k: number) => {
    const at = k < 0 ? BRIGHT : k;
    tiles.forEach((t, i) => light(t.sil, i === at));
    links.forEach((l, i) => l.classList.toggle("dash", i >= at));
    go((i) => (k < 0 ? REST[i] : i === k ? LIFT : i < k ? DONE : 0), (i) => Math.abs(i - at) * STEP_MS);
  };
  choose(-1);
  return answerByPick(s, STEPS.map((_, k) => mid(k)), [0, 2, 3], choose);
};
