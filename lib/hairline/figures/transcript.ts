import { mk } from "../stage";
import { answerByNearing, block, corners, flat, follow, light, scene, slide, writing, type Mount } from "../shapes";

/** Deposition summary: a thick transcript, and the short summary that lifts off the top. */

const W = 70, D = 86, SHEETS = 7, SHEET = 3, SKEW = [0, 2, -1.5, 1, -2, 1.5, 0];
const NOTE = { x: 14, y: 20, w: 42, d: 46, h: 3 };
const SHUT = 0, REST = 0.35, OPEN = 1, FAN = 2.6, LIFT = 26;

export const transcript: Mount = (stage, svg) => {
  const top = SHEETS * SHEET;
  const s = scene(stage, svg, [...corners(-2, 0, 0, W + 2, D, top), ...corners(NOTE.x, NOTE.y, top, NOTE.x + NOTE.w, NOTE.y + NOTE.d, top + FAN * SHEETS + LIFT)]);
  const { P, g } = s;
  const sheets = SKEW.map((x, i) => block(s, g, x, 0, i * SHEET, W + x, D, (i + 1) * SHEET, 2.5, 1));
  mk("path", { class: "nf lo", d: writing(P, flat(top), 9, D - 9, [52, 52, 40, 52, 52, 46, 52, 30], 9) }, sheets[SHEETS - 1].g);
  const note = block(s, g, NOTE.x, NOTE.y, top, NOTE.x + NOTE.w, NOTE.y + NOTE.d, top + NOTE.h, 3, 1.2);
  mk("path", { class: "nf", d: writing(P, flat(top + NOTE.h), NOTE.x + 8, NOTE.y + NOTE.d - 10, [26, 26, 16], 10) }, note.g);
  light(note.sil, true);
  const open = follow(s, REST * 100, (v) => {
    const k = v / 100;
    sheets.forEach((el, i) => slide(s, el.g, 0, 0, i * FAN * k));
    slide(s, note.g, 0, 0, SHEETS * FAN * k + LIFT * k);
  });
  return answerByNearing(s, P(W / 2, D / 2, top), SHUT * 100, OPEN * 100, REST * 100, open);
};
