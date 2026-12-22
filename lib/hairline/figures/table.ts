import { mk } from "../stage";
import { answerByPick, block, corners, flat, light, parts, scene, slide, writing, type Mount } from "../shapes";
import { seg, type Vec2 } from "../iso";

/** Review tables: files down the side, questions along the top. The answer you point at rises, and its row and column follow. */

const COLS = 4, ROWS = 4;
const FILE_W = 34, CELL_W = 22, CELL_D = 19, GAP = 3, PAD = 5;
const BOARD = 5, HEAD = 5, TILE = 4;
const PEAK = 15, CROSS = 5, STEP_MS = 40;
const REST = { row: 2, col: 2 };

const left = (c: number) => PAD + (c === 0 ? 0 : FILE_W + GAP + (c - 1) * (CELL_W + GAP));
const width = (c: number) => (c === 0 ? FILE_W : CELL_W);
const top = (r: number) => PAD + r * (CELL_D + GAP);
const BOARD_W = left(COLS - 1) + CELL_W + PAD, BOARD_D = top(ROWS - 1) + CELL_D + PAD;

export const table: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(0, 0, 0, BOARD_W, BOARD_D, BOARD + HEAD + PEAK));
  const { P, g } = s;
  block(s, g, 0, 0, 0, BOARD_W, BOARD_D, BOARD, 5, 1.4);

  const cells = Array.from({ length: ROWS * COLS }, (_, i) => {
    const row = Math.floor(i / COLS), col = i % COLS, x = left(col), y = top(row), w = width(col);
    const high = BOARD + (row === 0 ? HEAD : TILE), el = block(s, g, x, y, BOARD, x + w, y + CELL_D, high, 2.5, 1);
    // A heading has one line, and a file has two; the answers are blank.
    if (row === 0) mk("path", { class: "nf", d: seg(P(x + 5, y + CELL_D / 2, high), P(x + w - 5, y + CELL_D / 2, high)) }, el.g);
    else if (col === 0) mk("path", { class: "nf", d: writing(P, flat(high), x + 6, y + CELL_D - 6.5, [15, 22], 6) }, el.g);
    return { row, col, el, centre: P(x + w / 2, y + CELL_D / 2, high) as Vec2 };
  });

  const heightFrom = (row: number, col: number) => (c: { row: number; col: number }) =>
    c.row === row && c.col === col ? PEAK : c.row === row || c.col === col ? CROSS : 0;
  const rest = heightFrom(REST.row, REST.col);
  const go = parts(s, cells.map(rest), (i, v) => slide(s, cells[i].el.g, 0, 0, v));
  const choose = (k: number) => {
    const at = k < 0 ? REST : cells[k];
    cells.forEach((c) => light(c.el.sil, c.row === at.row && c.col === at.col));
    go((i) => heightFrom(at.row, at.col)(cells[i]), (i) => (Math.abs(cells[i].row - at.row) + Math.abs(cells[i].col - at.col)) * STEP_MS);
  };
  choose(-1);
  return answerByPick(s, cells.map((c) => c.centre), [5, 7, 13], choose);
};
