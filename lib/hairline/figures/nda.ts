import { type Vec2 } from "../iso";
import { mk, put, solid } from "../stage";
import { answerByNearing, arc, card, corners, cutout, cutoutIn, facingLeft, follow, light, loop, marks, page, plate, putCutout, round, scene, slide, type Mount } from "../shapes";

/** NDA review: an agreement under a padlock. Come near and the shackle springs up. */

const PAGE = { w: 66, h: 88 }, LINES = [28, 50, 50, 42, 50, 50, 36, 50];
const LOCK = { x: 19, y: 14, z: 10, w: 40, h: 30, thick: 9 };
const BOW = { r: 14, bar: 4.4, leg: 16 };
const SHUT = 0, REST = 5, OPEN = 15;

const shackle = (): Vec2[] => {
  const u = LOCK.w / 2, top = LOCK.h + BOW.leg - 6, inside = BOW.r - BOW.bar;
  return [[u + BOW.r, LOCK.h - 12], ...arc(u, top, BOW.r, 0, 180), [u - BOW.r, LOCK.h - 12], [u - inside, LOCK.h - 12], ...arc(u, top, inside, 180, 0), [u + inside, LOCK.h - 12]];
};

export const nda: Mount = (stage, svg) => {
  const s = scene(stage, svg, [...corners(0, -2, 0, PAGE.w, 0, PAGE.h), ...corners(LOCK.x, LOCK.y - LOCK.thick, LOCK.z, LOCK.x + LOCK.w, LOCK.y, LOCK.z + LOCK.h + BOW.leg + BOW.r + OPEN - 6)]);
  page(s, s.g, facingLeft(0), PAGE.w, PAGE.h, LINES, 9);
  const at = facingLeft(LOCK.y, LOCK.x, LOCK.z), bow = cutoutIn(s.g);
  putCutout(bow, cutout(s.P, facingLeft(LOCK.y - 3, LOCK.x, LOCK.z), loop(shackle()), 3));
  [bow.edge, bow.face].forEach((line) => light(line, true));
  const body = solid(s.g);
  put(body, plate(s.P, at, ...card(0, 0, LOCK.w, LOCK.h, 5, 1.6), LOCK.thick));
  mk("path", { class: "nf", d: marks(s.P, at, [round(LOCK.w / 2, 17, 3.4), card(LOCK.w / 2 - 1.2, 7, LOCK.w / 2 + 1.2, 14, 1)[0]]) }, s.g);
  const rise = follow(s, REST, (z) => slide(s, bow.g, 0, 0, z));
  return answerByNearing(s, s.P(...at(LOCK.w / 2, LOCK.h / 2, 0)), SHUT, OPEN, REST, rise);
};
