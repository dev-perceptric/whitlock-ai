import { mk, put, solid } from "../stage";
import { answerByNearing, card, corners, facingLeft, follow, light, marks, plate, plateIn, scene, slide, writing, type Mount } from "../shapes";

/** Calendar link: a date coming off the page and onto your own phone. */

const W = 56, H = 104, THICK = 6, BEZEL = 4;
const DAYS = { cols: 4, rows: 5, w: 7.6, h: 8, dx: 10.8, dy: 12.4, u: 8, v: 14 };
const TILE = { u: 12, v: 38, w: 38, h: 36 };
const IN = 3, REST = 20, OUT = 42;

export const phone: Mount = (stage, svg) => {
  const s = scene(stage, svg, [...corners(0, -THICK, 0, W, 0, H), ...corners(TILE.u, 0, TILE.v, TILE.u + TILE.w, OUT, TILE.v + TILE.h)]);
  const { P, g } = s, at = facingLeft(0);
  plateIn(s, g, at, ...card(0, 0, W, H, 8, 1.8), THICK);
  mk("path", { class: "nf", d: marks(P, at, [card(BEZEL, BEZEL, W - BEZEL, H - BEZEL, 5)[0], card(W / 2 - 7, H - 10.5, W / 2 + 7, H - 7.5, 1.4)[0]]) + writing(P, at, 9, H - 20, [20], 1) }, g);
  const days = Array.from({ length: DAYS.cols * DAYS.rows }, (_, i) => {
    const u = DAYS.u + (i % DAYS.cols) * DAYS.dx, v = DAYS.v + Math.floor(i / DAYS.cols) * DAYS.dy;
    return card(u, v, u + DAYS.w, v + DAYS.h, 1.6)[0];
  });
  mk("path", { class: "nf lo", d: marks(P, at, days) }, g);
  const tile = solid(g), face = facingLeft(0, TILE.u, TILE.v);
  put(tile, plate(P, face, ...card(0, 0, TILE.w, TILE.h, 4, 1.4), 3));
  light(tile.sil, true);
  mk("path", { class: "nf", d: writing(P, face, 0.5, TILE.h - 10, [TILE.w - 1], 1) + marks(P, face, [card(13, 7, 25, 19, 2.5)[0]]) }, tile.g);
  const move = follow(s, REST, (y) => slide(s, tile.g, 0, y, 0));
  return answerByNearing(s, P(W / 2, OUT / 2, H / 2), OUT, IN, REST, move);
};
