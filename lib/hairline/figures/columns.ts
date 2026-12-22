import { seg } from "../iso";
import { mk } from "../stage";
import { answerByPick, block, corners, light, parts, scene, slide, type Mount } from "../shapes";

/** Column sets: columns racked side by side. The one you point at slides out, ready for the next table. */

const COLS = 5, COL_W = 21, GAP = 3.5, PAD = 5, D = 88;
const RACK = 4, COL = 6, HEAD_D = 17, HEAD = 3;
const OUT = 26, NEAR = 6, REST = [0, 3, 0, 16, 2], BRIGHT = 3, STEP_MS = 45;
const ROWS = [34, 50, 66];
const RACK_W = 2 * PAD + COLS * COL_W + (COLS - 1) * GAP;

export const columns: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(0, 0, 0, RACK_W, D + 2 * PAD + OUT, RACK + COL + HEAD));
  const { P, g } = s;
  block(s, g, 0, 0, 0, RACK_W, D + 2 * PAD, RACK, 5, 1.4);
  const cols = Array.from({ length: COLS }, (_, i) => {
    const x = PAD + i * (COL_W + GAP), y = PAD, z = RACK + COL, el = block(s, g, x, y, RACK, x + COL_W, y + D, z, 3, 1.1);
    mk("path", { class: "nf lo", d: ROWS.map((r) => seg(P(x + 3, y + r, z), P(x + COL_W - 3, y + r, z))).join("") }, el.g);
    const head = block(s, el.g, x + 2.5, y + 3, z, x + COL_W - 2.5, y + HEAD_D, z + HEAD, 2.4, 1);
    return { el, head, centre: P(x + COL_W / 2, y + D / 2, z) };
  });
  const go = parts(s, REST, (i, v) => slide(s, cols[i].el.g, 0, v, 0));
  const choose = (k: number) => {
    const at = k < 0 ? BRIGHT : k;
    cols.forEach((c, i) => light(c.el.sil, i === at));
    go((i) => (k < 0 ? REST[i] : i === k ? OUT : Math.abs(i - k) === 1 ? NEAR : 0), (i) => Math.abs(i - at) * STEP_MS);
  };
  choose(-1);
  return answerByPick(s, cols.map((c) => c.centre), [1, 4], choose);
};
