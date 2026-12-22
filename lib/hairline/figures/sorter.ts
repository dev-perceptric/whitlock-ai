import { prism, rrect, seg } from "../iso";
import { mk, put, solid } from "../stage";
import { answerByPick, block, card, corners, facingLeft, light, parts, recess, scene, type Mount } from "../shapes";

/** Records requests: a sorting rack with a slot for each provider. The letter you point at slides out, on its way. */

const COLS = 2, ROWS = 3, CELL = { w: 50, h: 22 }, WALL = 6, DEEP = 26;
const W = COLS * CELL.w + (COLS + 1) * WALL, H = ROWS * CELL.h + (ROWS + 1) * WALL, D = 40;
const LETTER = { side: 4, thick: 2.4, flap: 13 };
/** How far each letter stands out: bottom row first, left to right. */
const REST = [7, 3, 4, 16, 9, 5], OUT = 36, BRIGHT = 3, STEP_MS = 30;

export const sorter: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(0, 0, 0, W, D + OUT, H));
  const { P, g } = s;
  block(s, g, 0, 0, 0, W, D, H, 3, 1.6);
  const cells = REST.map((_, i) => ({ x: WALL + (i % COLS) * (CELL.w + WALL), z: WALL + Math.floor(i / COLS) * (CELL.h + WALL) }));
  cells.forEach((c) => recess(s, g, facingLeft(D, c.x, c.z), card(0, 0, CELL.w, CELL.h, 2)[0], DEEP));
  const letters = cells.map(() => {
    const el = solid(g);
    return { el, flap: mk("path", { class: "nf lo" }, el.g) };
  });
  // Only the part outside the rack is drawn; the rest is behind its face.
  const go = parts(s, REST, (i, out) => {
    const { x, z } = cells[i], [x0, x1, top, end] = [x + LETTER.side, x + CELL.w - LETTER.side, z + LETTER.thick, D + out];
    put(letters[i].el, prism(P, s.front, rrect(x0, D, x1, end, 1), null, z, top));
    const point = P((x0 + x1) / 2, end - Math.min(out, LETTER.flap), top);
    letters[i].flap.setAttribute("d", seg(P(x0, end, top), point) + seg(point, P(x1, end, top)));
  });
  const choose = (k: number) => {
    const at = k < 0 ? BRIGHT : k;
    letters.forEach((l, i) => light(l.el.sil, i === at));
    go((i) => (i === k ? OUT : REST[i]), (i) => (i === k ? 0 : STEP_MS));
  };
  choose(-1);
  return answerByPick(s, cells.map((c) => P(c.x + CELL.w / 2, D, c.z + CELL.h / 2)), [4, 1], choose);
};
