import { mk } from "../stage";
import { answerByNearing, card, corners, cutout, cutoutIn, facingLeft, follow, light, marks, outline, page, plateIn, putCutout, scene, slide, type Mount } from "../shapes";

/** Dates from email: an open envelope, and the date inside it rising into view. */

const W = 100, H = 60, FLAP = 38, NOTE = { x: 15, w: 70, h: 58, y: 3 };
const TUCKED = 4, REST = 18, OUT = 44;
const DAYS = { cols: 5, rows: 3, w: 7, h: 6.4, dx: 11.2, dy: 10, u: 9, v: 14, marked: 8 };

export const mail: Mount = (stage, svg) => {
  const s = scene(stage, svg, [...corners(0, -2, 0, W, 8, H), ...corners(NOTE.x, 0, 0, NOTE.x + NOTE.w, NOTE.y, NOTE.h + OUT)]);
  const { P, g } = s;
  plateIn(s, g, facingLeft(0), outline([[0, 0], [W, 0], [W, H], [W / 2, H + FLAP], [0, H]], [2, 2, 1.5, 4, 1.5]), null, 1.6);
  const note = mk("g", {}, g), at = facingLeft(NOTE.y, NOTE.x);
  const sheet = page(s, note, at, NOTE.w, NOTE.h, [24], 8);
  light(sheet.sil, true);
  const days = Array.from({ length: DAYS.cols * DAYS.rows }, (_, i) => {
    const u = DAYS.u + (i % DAYS.cols) * DAYS.dx, v = DAYS.v + Math.floor(i / DAYS.cols) * DAYS.dy;
    return card(u, v, u + DAYS.w, v + DAYS.h, 1.4)[0];
  });
  mk("path", { class: "nf lo", d: marks(P, at, days.filter((_, i) => i !== DAYS.marked)) }, sheet.g);
  mk("path", { class: "nf hi", d: marks(P, at, [days[DAYS.marked]]) }, sheet.g);
  const pocket = cutoutIn(g);
  putCutout(pocket, cutout(P, facingLeft(7), outline([[0, 0], [W, 0], [W, H], [W / 2, H * 0.42], [0, H]], [2, 2, 1, 4, 1]), 1.6));
  const rise = follow(s, REST, (z) => slide(s, note, 0, 0, z));
  return answerByNearing(s, P(W / 2, NOTE.y, H), TUCKED, OUT, REST, rise);
};
